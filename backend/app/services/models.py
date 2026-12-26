from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor, GradientBoostingClassifier, GradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, LinearRegression, Ridge
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, PolynomialFeatures, StandardScaler
from sklearn.svm import SVC, SVR
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor


class _CalibratedSVC:
    """SVC wrapped in CalibratedClassifierCV so predict_proba is available
    without the deprecated probability=True parameter (removed in sklearn 1.11)."""

    def __new__(cls, C=1.0, **_):
        return CalibratedClassifierCV(SVC(C=C), ensemble=False)


def catalog(profile, rows):
    classification = profile['task'] == 'classification'
    linear = (LogisticRegression, [{'C': c, 'class_weight': w, 'max_iter': 700}
              for c in [1, .1, 10] for w in ([None, 'balanced'] if profile['imbalanced'] else [None])])
    families = [
        linear if classification else (LinearRegression, [{}]),
        (DecisionTreeClassifier if classification else DecisionTreeRegressor,
         [{'max_depth': depth, 'min_samples_leaf': leaf, 'random_state': 42}
          for depth in [5, 10, None] for leaf in [1, 3]]),
        (RandomForestClassifier if classification else RandomForestRegressor,
         [{'n_estimators': trees, 'max_depth': depth, 'random_state': 42}
          for trees in [50, 100, 200] for depth in [5, 10, 20]]),
        (KNeighborsClassifier if classification else KNeighborsRegressor,
         [{'n_neighbors': n, 'weights': w} for n in [5, 9, 15] if n <= rows for w in ['uniform', 'distance']]),
        (GradientBoostingClassifier if classification else GradientBoostingRegressor,
         [{'n_estimators': n, 'max_depth': depth, 'random_state': 42} for n in [50, 100] for depth in [2, 3]]),
    ]
    if not classification:
        families.append((Ridge, [{'alpha': a} for a in [0.1, 1.0, 10.0, 100.0]]))
    if rows <= 3500:
        families.append((_CalibratedSVC if classification else SVR,
                         [{'C': c} for c in [1, .1, 10]]))
    if classification:
        families.append((GaussianNB, [{'var_smoothing': value} for value in [1e-9, 1e-8, 1e-7]]))
    elif not profile['categorical'] and len(profile['numeric']) <= 10:
        families.append((PolynomialFeatures, [{'degree': 2}, {'degree': 3}]))
    if profile['imbalanced']:
        families[2][1].append({'n_estimators': 100, 'max_depth': 10, 'class_weight': 'balanced', 'random_state': 42})
    return families


def build(profile, estimator, params):
    columns = ColumnTransformer([
        ('numeric', make_pipeline(SimpleImputer(strategy='median', keep_empty_features=True), StandardScaler()), profile['numeric']),
        ('category', make_pipeline(SimpleImputer(strategy='constant', fill_value='(missing)'),
                                   OneHotEncoder(handle_unknown='ignore', max_categories=25, sparse_output=False)),
         profile['categorical']),
    ])
    if estimator is PolynomialFeatures:
        return make_pipeline(columns, estimator(include_bias=False, **params), LinearRegression())
    return make_pipeline(columns, estimator(**params))
