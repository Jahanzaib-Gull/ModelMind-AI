from io import BytesIO
import numpy as np
import pandas as pd
from pandas.api.types import is_numeric_dtype


MAX_CSV_MIB = 25
MAX_CSV_BYTES = MAX_CSV_MIB * 1024 * 1024
MAX_CSV_ROWS = 50_000
MAX_CSV_COLUMNS = 200


def read_csv(raw):
    if len(raw) > MAX_CSV_BYTES:
        raise ValueError(f'CSV must be {MAX_CSV_MIB} MiB or smaller.')

    source = BytesIO(raw)
    try:
        header = pd.read_csv(source, nrows=0)
    except pd.errors.EmptyDataError as exc:
        raise ValueError('Upload a CSV with column headers and at least one row.') from exc
    if len(header.columns) > MAX_CSV_COLUMNS:
        raise ValueError(f'CSV must have at most {MAX_CSV_COLUMNS:,} columns.')

    source.seek(0)
    frame = pd.read_csv(source, nrows=MAX_CSV_ROWS + 1)
    if frame.empty:
        raise ValueError('CSV must contain at least one data row.')
    if len(frame) > MAX_CSV_ROWS:
        raise ValueError(f'CSV must have at most {MAX_CSV_ROWS:,} rows.')
    return frame


def features(frame, numeric, categorical):
    required = numeric + categorical
    missing = [name for name in required if name not in frame]
    if missing:
        raise ValueError('Missing features: ' + ', '.join(missing))
    result = frame[required].copy()
    for name in numeric:
        result[name] = pd.to_numeric(result[name], errors='coerce').replace([np.inf, -np.inf], np.nan)
    for name in categorical:
        result[name] = result[name].map(lambda value: str(value) if pd.notna(value) else np.nan)
    return result


def prepare(frame, target, task):
    if target not in frame:
        raise ValueError('Select a target column from the CSV.')
    data = frame.dropna(subset=[target]).drop_duplicates()
    y = data[target]
    if len(data) < 40 or y.nunique() < 2 or len(data.columns) < 2:
        raise ValueError('Use 40 unique labeled rows, at least two target values and one feature.')
    if task == 'auto':
        task = 'classification' if not is_numeric_dtype(y) or y.nunique() <= min(20, len(y)//5) else 'regression'
    counts = {}
    if task == 'classification':
        y = y.astype(str)
        counts = {key: int(value) for key, value in y.value_counts().items()}
        if min(counts.values()) < 10 or len(counts) > 30:
            raise ValueError('Classification requires at least 10 rows per class and up to 30 classes.')
    else:
        y = pd.to_numeric(y, errors='raise')
        if not np.isfinite(y).all():
            raise ValueError('Regression targets must be finite.')
    x = data.drop(columns=[target])
    numeric = x.select_dtypes(include='number').columns.tolist()
    categorical = [col for col in x if col not in numeric]
    imbalanced = bool(counts) and max(counts.values()) >= 2 * min(counts.values())
    metrics = ['accuracy', 'f1', 'precision', 'recall', 'roc_auc'] if counts else ['rmse', 'mae', 'mse', 'r2']
    metric = ('f1' if imbalanced else 'accuracy') if counts else 'rmse'
    return features(x, numeric, categorical), y, {
        'task': task, 'metrics': metrics, 'metric': metric, 'counts': counts,
        'numeric': numeric, 'categorical': categorical, 'imbalanced': imbalanced,
    }

