"""Build portable experiment exports using the training environment's versions."""
import csv
import io
import json
from importlib.metadata import version
from xml.sax.saxutils import escape

from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

PACKAGES = ['scikit-learn', 'pandas', 'numpy', 'joblib', 'scipy', 'threadpoolctl']


def write_exports(bundle, report):
    winner = report['trials'][0]
    config = {'target': report['target'], 'task': report['profile']['task'], 'model': winner['model'],
              'parameters': winner['parameters'], 'options': report['options'], 'metric': report['metric']}
    bundle.writestr('configuration.json', json.dumps(config, indent=2))
    decisions = sorted(report['trials'], key=lambda trial: trial['trial'])
    bundle.writestr('agent_decisions.json', json.dumps(decisions, indent=2))
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(['feature', 'importance'])
    writer.writerows(report['feature_importance'])
    bundle.writestr('feature_importance.csv', stream.getvalue())
    versions = report.get('versions') or {name: version(name) for name in PACKAGES}
    bundle.writestr('requirements.txt', ''.join(f'{key}=={value}\n' for key, value in versions.items()))
    buffer = io.BytesIO()
    styles = getSampleStyleSheet()
    story = [Paragraph('ModelMind AI | Experiment report', styles['Title'])]
    sections = {
        'Recommendation': [winner['model'], f"Target: {report['target']} | Primary metric: {report['metric']}",
                           f"Validation utility: {winner['utility']:.4f}", str(winner['parameters'])],
        'Held-out evaluation': [f'{key}: {value:.4f}' for key, value in report['test'].items()
                                if isinstance(value, (float, int))],
        'Validation ranking': [f"{rank}. {item['model']} | utility {item['utility']:.4f} | {item['seconds']:.3f}s"
                               for rank, item in enumerate(report['trials'], 1)],
        'Feature importance': [f'{key}: {value:.4f}' for key, value in report['feature_importance']],
    }
    for title, lines in sections.items():
        story.append(Paragraph(title, styles['Heading2']))
        for line in lines:
            story.append(Paragraph(escape(line), styles['BodyText']))
        story.append(Spacer(1, 3*mm))
    SimpleDocTemplate(buffer).build(story)
    bundle.writestr('experiment_report.pdf', buffer.getvalue())

