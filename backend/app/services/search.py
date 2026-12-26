from random import Random
from time import perf_counter, process_time
from importlib.metadata import version
import psutil
from .reporting import PACKAGES

import numpy as np
import pandas as pd
from sklearn.inspection import permutation_importance
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, mean_absolute_error,
                             mean_squared_error, precision_score, r2_score, recall_score, roc_auc_score)
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score, train_test_split

from .datasets import prepare
from .models import _CalibratedSVC, build, catalog


class ExperimentCancelled(Exception):
    """Raised cooperatively when a running experiment is cancelled by the user."""


_CV_SCORING = {
    'accuracy': 'accuracy',
    'f1': 'f1_macro',
    'precision': 'precision_macro',
    'recall': 'recall_macro',
    'roc_auc': 'roc_auc_ovr',
    'rmse': 'neg_root_mean_squared_error',
    'mae': 'neg_mean_absolute_error',
    'mse': 'neg_mean_squared_error',
    'r2': 'r2',
}


def evaluate(model, x, y, classification):
    start = perf_counter()
    predictions = model.predict(x)
    scores = {'prediction_seconds': perf_counter() - start}
    if classification:
        labels = model.classes_
        probabilities = model.predict_proba(x)
        try:
            auc = (roc_auc_score(y, probabilities[:, 1]) if len(labels) == 2 else
                   roc_auc_score(y, probabilities, labels=labels, multi_class='ovr'))
        except ValueError:
            auc = 0.0
        scores.update(accuracy=accuracy_score(y, predictions), roc_auc=float(auc),
                      f1=f1_score(y, predictions, average='macro', zero_division=0),
                      precision=precision_score(y, predictions, average='macro', zero_division=0),
                      recall=recall_score(y, predictions, average='macro', zero_division=0),
                      labels=labels.tolist(), matrix=confusion_matrix(y, predictions, labels=labels).tolist())
    else:
        mse = mean_squared_error(y, predictions)
        scores.update(mse=mse, rmse=float(np.sqrt(mse)), mae=mean_absolute_error(y, predictions),
                      r2=r2_score(y, predictions))
    return scores


def _cv_mean(estimator_fn, x_train, y_train, metric, classification, cv_folds):
    if not cv_folds or cv_folds < 2:
        return None
    n_splits = int(cv_folds)
    if classification:
        min_class = int(y_train.value_counts().min())
        n_splits = min(n_splits, min_class)
        if n_splits < 2:
            return None
        splitter = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
        scoring = 'roc_auc' if metric == 'roc_auc' and y_train.nunique() == 2 else _CV_SCORING[metric]
    else:
        n_splits = min(n_splits, len(x_train))
        if n_splits < 2:
            return None
        splitter = KFold(n_splits=n_splits, shuffle=True, random_state=42)
        scoring = _CV_SCORING[metric]
    raw = cross_val_score(estimator_fn(), x_train, y_train, cv=splitter, scoring=scoring, error_score=np.nan)
    finite = raw[np.isfinite(raw)]
    if finite.size == 0:
        return None
    mean_val = float(finite.mean())
    if metric in {'rmse', 'mae', 'mse'}:
        mean_val = -mean_val
    return round(mean_val, 6)


def run(frame, target, options, on_trial=None, should_cancel=None):
    x, y, profile = prepare(frame, target, options.task)
    classification = profile['task'] == 'classification'
    x_train, x_hold, y_train, y_hold = train_test_split(x, y, test_size=.30, random_state=42,
                                                       stratify=y if classification else None)
    x_val, x_test, y_val, y_test = train_test_split(x_hold, y_hold, test_size=.5, random_state=42,
                                                   stratify=y_hold if classification else None)
    metric = options.metric or profile['metric']
    if metric not in profile['metrics']:
        raise ValueError('Metric is incompatible with the selected task.')
    families = catalog(profile, len(x_train))
    pool = [(f, i) for f, (_, configs) in enumerate(families) for i in range(len(configs))]
    if options.strategy == 'random':
        Random(42).shuffle(pool)
    opening = list(range(len(families)))
    if profile['imbalanced'] or len(x_train) >= 3500:
        opening = [1, 2, 0] + opening[3:]
    trials, best_by_family = [], {}
    start = perf_counter()
    cpu_start = process_time()
    process = psutil.Process()
    rss = process.memory_info().rss
    stale = 0
    best_utility = float('-inf')
    stop = 'Search space exhausted'
    std = max(float(y_train.std()), 1e-12) if not classification else 1
    cv_folds = getattr(options, 'cv_folds', 0) or 0
    while pool and len(trials) < options.trials:
        if should_cancel is not None and should_cancel():
            raise ExperimentCancelled('Experiment cancelled by user.')
        if trials and perf_counter() - start >= options.seconds:
            stop = 'Time budget reached'
            break
        if options.strategy != 'agent':
            pick, reason = pool[0], f'{options.strategy.title()} candidate order'
        elif len(trials) < len(opening):
            pick, reason = (opening[len(trials)], 0), 'Sample an eligible model family'
        else:
            def priority(candidate):
                family, index = candidate
                current = best_by_family[family]
                proposed = families[family][1][index]
                previous = current['parameters']
                distance = sum(proposed.get(key) != previous.get(key) for key in proposed.keys() | previous.keys())
                return distance == 1, current['utility'], -distance

            pick = max(pool, key=priority)
            reason = 'Explore a nearby configuration and retain improvements in validation utility'
        pool.remove(pick)
        family, index = pick
        estimator, configurations = families[family]
        parameters = configurations[index]
        model = build(profile, estimator, parameters)
        tick = perf_counter()
        model.fit(x_train, y_train)
        elapsed = perf_counter() - tick
        scores = evaluate(model, x_val, y_val, classification)
        cv_score = None
        if cv_folds >= 2:
            cv_score = _cv_mean(lambda: build(profile, estimator, parameters), x_train, y_train, metric, classification, cv_folds)
            if cv_score is not None:
                scores['cv_' + metric] = cv_score
        score = cv_score if cv_score is not None else scores[metric]
        scale = std**2 if metric == 'mse' else std
        performance = 1 / (1 + score/scale) if metric in {'mae', 'mse', 'rmse'} else max(0, score)
        utility = (1-options.cost_weight)*performance - options.cost_weight*elapsed/(1+elapsed)
        trial = {'trial': len(trials)+1, 'family': family, 'model': (
            'PolynomialRegression' if estimator.__name__ == 'PolynomialFeatures' else
            'SVC' if estimator is _CalibratedSVC else estimator.__name__),
            'parameters': parameters, 'validation': scores, 'seconds': elapsed, 'utility': utility, 'reason': reason}
        rss = max(rss, process.memory_info().rss)
        if utility > best_utility + 1e-6:
            best_utility, stale = utility, 0
        else:
            stale += 1
        trials.append(trial)
        if on_trial is not None:
            on_trial(trial)
        if family not in best_by_family or utility > best_by_family[family]['utility']:
            best_by_family[family] = trial
        if options.strategy == 'agent' and options.patience and len(trials) >= len(opening) and stale >= options.patience:
            stop = 'No further utility improvement'
            break
    if len(trials) == options.trials:
        stop = 'Trial budget reached'
    ranked = sorted(trials, key=lambda row: row['utility'], reverse=True)
    best = ranked[0]
    estimator = families[best['family']][0]
    model = build(profile, estimator, best['parameters'])
    model.fit(x_train, y_train)
    importance = permutation_importance(model, x_val, y_val, n_repeats=2, random_state=42,
                                       scoring='f1_macro' if classification else 'neg_root_mean_squared_error')
    model.fit(pd.concat([x_train, x_val]), pd.concat([y_train, y_val]))
    fitted = model.steps[-1][1]
    return model, {
        'stop_reason': stop, 'process_cpu_seconds': process_time()-cpu_start,
        'sampled_rss_mib': rss/1048576, 'defaults': estimator().get_params(deep=False),
        'versions': {name: version(name) for name in PACKAGES},
        'target': target, 'profile': profile, 'metric': metric, 'options': options.model_dump(),
        'trials': ranked, 'test': evaluate(model, x_test, y_test, classification),
        'splits': [len(x_train), len(x_val), len(x_test)], 'elapsed': perf_counter()-start,
        'feature_importance': sorted(zip(x.columns, importance.importances_mean.tolist()), key=lambda item: -item[1]),
        'learned_parameters': {key: np.asarray(getattr(fitted, key)).tolist()
                               for key in ('coef_', 'intercept_') if hasattr(fitted, key)},
    }
