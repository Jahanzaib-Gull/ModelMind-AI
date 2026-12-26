import pandas as pd
import pytest

from app.schemas import SearchOptions
from app.services import datasets, models, search


def _classification_df(n=80):
    rows = []
    for i in range(n):
        age = 20 + (i % 40)
        income = 30000 + (i % 10) * 8000
        group = 'A' if i % 2 == 0 else 'B'
        approved = 'yes' if (income > 60000 or age > 42) else 'no'
        rows.append({'age': age, 'income': income, 'group': group, 'approved': approved})
    return pd.DataFrame(rows)


def _regression_df(n=80):
    rows = []
    for i in range(n):
        sqft = 800 + i * 25
        beds = 1 + (i % 4)
        price = 100000 + sqft * 110 + beds * 15000 + (i % 5) * 500
        rows.append({'sqft': sqft, 'beds': beds, 'price': float(price)})
    return pd.DataFrame(rows)


def test_read_csv_rejects_empty():
    with pytest.raises(ValueError):
        datasets.read_csv(b'')


def test_features_rejects_missing_column():
    df = pd.DataFrame({'a': [1, 2]})
    with pytest.raises(ValueError, match='Missing features'):
        datasets.features(df, ['a', 'b'], [])


def test_ridge_in_regression_catalog():
    _, _, profile = datasets.prepare(_regression_df(), 'price', 'auto')
    assert profile['task'] == 'regression'
    names = [est.__name__ for est, _ in models.catalog(profile, 60)]
    assert 'Ridge' in names
    assert 'LinearRegression' in names
    assert 'GradientBoostingRegressor' in names


@pytest.mark.parametrize('strategy', ['agent', 'grid', 'random'])
def test_classification_search_strategies(strategy):
    df = _classification_df()
    opts = SearchOptions(task='classification', strategy=strategy, trials=4, seconds=30)
    model, report = search.run(df, 'approved', opts)
    assert model is not None
    assert len(report['trials']) == 4
    assert 'accuracy' in report['test']
    assert 'f1' in report['test']
    assert 'matrix' in report['test']


def test_regression_search_with_cv():
    df = _regression_df()
    opts = SearchOptions(task='regression', strategy='agent', trials=4, seconds=30, cv_folds=3)
    model, report = search.run(df, 'price', opts)
    assert model is not None
    assert 'rmse' in report['test']
    assert 'r2' in report['test']
    assert any('cv_rmse' in t['validation'] for t in report['trials'])


def test_search_cooperative_cancellation():
    df = _classification_df()
    opts = SearchOptions(task='classification', strategy='agent', trials=5, seconds=30)
    calls = {'n': 0}

    def should_cancel():
        calls['n'] += 1
        return calls['n'] >= 2

    with pytest.raises(search.ExperimentCancelled):
        search.run(df, 'approved', opts, should_cancel=should_cancel)
