"""Refit the exported winning configuration on a compatible labeled CSV."""
import argparse
import json
from pathlib import Path
import joblib
import pandas as pd

from app.services.datasets import prepare
from app.services.models import build, catalog

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv')
    args = parser.parse_args()
    config = json.loads(Path('configuration.json').read_text(encoding='utf-8'))
    x, y, profile = prepare(pd.read_csv(args.csv), config['target'], config['task'])
    for estimator, _ in catalog(profile, min(len(x), 3500)):
        name = 'PolynomialRegression' if estimator.__name__ == 'PolynomialFeatures' else estimator.__name__
        if name == config['model']:
            model = build(profile, estimator, config['parameters'])
            model.fit(x, y)
            joblib.dump(model, 'refitted_model.joblib')
            break
    else:
        raise SystemExit('The supplied dataset is incompatible with the exported model.')

