"""Run live integration checks against a local API. Creates a private demo account."""
import argparse
import csv
import io
import json
import secrets
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--api', default='http://localhost:8000/api')
    parser.add_argument('--out', type=Path, default=ROOT / 'benchmarks.csv')
    args = parser.parse_args()
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
    def call(route, data=None, kind=None, binary=False, guest=False, session=None):
        req = urllib.request.Request(args.api+route, data=data, headers={'Content-Type':kind} if kind else {})
        opener = urllib.request.urlopen if guest else (session or client).open
        with opener(req, timeout=180) as response:
            result = response.read()
        return result if binary else json.loads(result)

    def upload(route, file, **fields):
        boundary = secrets.token_hex(16)
        parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
                 for key,value in fields.items()]
        parts += [f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="data.csv"\r\nContent-Type: text/csv\r\n\r\n'.encode(),
                  file.read_bytes(), f'\r\n--{boundary}--\r\n'.encode()]
        return call(route, b''.join(parts), 'multipart/form-data; boundary='+boundary)

    assert call('/health')['status'] == 'ready'
    creds = {'username':'demo_'+secrets.token_hex(5),'password':secrets.token_urlsafe(24)}
    payload = json.dumps(creds).encode()
    call('/account/register',payload,'application/json')
    call('/account/logout',b'','application/json')
    call('/account/login',payload,'application/json')
    assert call('/account/me')['username']==creds['username']
    other = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
    other_payload = json.dumps({'username':'demo_'+secrets.token_hex(5),'password':secrets.token_urlsafe(24)}).encode()
    call('/account/register',other_payload,'application/json',session=other)
    assert call('/experiments',session=other) == []
    results = []
    for task,target in [('classification','approved'),('regression','price')]:
        file = ROOT / 'samples' / f'{task}.csv'
        assert upload('/datasets/inspect',file)['rows']==160
        assert upload('/datasets/recommend',file,target=target)['task']==task
        dataset_id = None
        for strategy in ['agent','grid','random']:
            options = {'strategy':strategy,'trials':12,'seconds':120}
            report = upload('/experiments',file,target=target,options=json.dumps(options))
            assert report['dataset_id']
            if dataset_id is None:
                dataset_id = report['dataset_id']
            assert report['dataset_id'] == dataset_id
            key = report['metric']
            best = report['trials'][0]
            assert report['splits']==[112,24,24] and len(report['trials'])==12
            route='/experiments/'+report['id']
            zipdata=call(route+'/export',binary=True)
            with ZipFile(io.BytesIO(zipdata)) as archive:
                assert archive.testzip() is None
                assert archive.read('experiment_report.pdf').startswith(b'%PDF')
                assert 'train_model.py' in archive.namelist()
            predictions=upload(route+'/predict',file)['predictions']
            assert len(predictions)==160
            try:
                call(route+'/export',binary=True,guest=True)
            except urllib.error.HTTPError as exc:
                assert exc.code==401
            else:
                raise AssertionError('Private export visible in guest workspace')
            assert call(route)['id'] == report['id']
            for protected_route in (route, route+'/export'):
                try:
                    call(protected_route, session=other)
                except urllib.error.HTTPError as exc:
                    assert exc.code == 404
                else:
                    raise AssertionError('Private run visible to a different account')
            assert call('/experiments',session=other) == []
            results.append(dict(task=task,strategy=strategy,model=best['model'],metric=key,
                                validation=best['validation'][key],test=report['test'][key],
                                trials=len(report['trials']),seconds=report['elapsed'],utility=best['utility']))
            print(task,strategy,'passed',flush=True)
    assert len(call('/experiments'))==6
    call('/account/logout',b'','application/json')
    with args.out.open('w',newline='',encoding='utf-8') as stream:
        writer=csv.DictWriter(stream, fieldnames=results[0].keys())
        writer.writeheader()
        writer.writerows(results)

if __name__ == '__main__':
    main()



