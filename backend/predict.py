import argparse
from pathlib import Path

import joblib
import json
import pandas as pd

from app.services.datasets import features

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Predict with a trusted ModelMind export.')
    parser.add_argument('csv')
    args = parser.parse_args()
    profile = json.loads(Path('report.json').read_text(encoding='utf-8'))['profile']
    frame = features(pd.read_csv(args.csv), profile['numeric'], profile['categorical'])
    model = joblib.load('trained_model.joblib')
    pd.DataFrame({'prediction': model.predict(frame)}).to_csv('predictions.csv', index=False)

