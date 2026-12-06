# Demonstration and evaluation

1. Restart the upgraded API and frontend using README.md. Visit localhost:3000 and create an account for private history.
2. Inspect samples/classification.csv and select approved. Review the class distribution and recommended metric.
3. Set 12 trials, 120 seconds, training cost weight 0.15 and early stopping 0. Click **Compare all 3 strategies**. Each method gets the same split, candidates and budget.
4. Select a comparison row and inspect the top model families, validation utility, confusion matrix and held-out metrics. Early stopping applies to the agent after initial family exploration. CPU time and sampled resident memory describe the backend process and can include concurrent work.
5. Download the ZIP. Read experiment_report.pdf, inspect the configuration and decisions, and use predict.py or train_model.py on compatible rows.
6. Predict on samples/prediction.csv using the classification winner. Repeat the comparison with regression.csv and price.

## Recorded experiments

benchmarks.csv contains actual API measurements on the two bundled synthetic datasets. Each file contained 160 rows: 112 training, 24 validation and 24 test. On classification, agent and random each scored 24/24 correct; grid scored 23/24. On regression, agent and grid selected linear regression with test RMSE 1384.16. Random selected gradient boosting with RMSE 3006.83. These results describe one split and one machine.

## Repeat verification

With the backend running, run the following command from the project root. The check creates a new private test account and six experiments in the configured database. Use a separate database for isolated test runs.

```powershell
.\backend\.venv\Scripts\python.exe backend/verify.py --out benchmarks-local.csv
```

The check exercises registration, login, logout, task inference, all three strategies, prediction, history, export integrity and denial of guest access to private exports. To verify the production frontend, stop its dev process and run npm.cmd run build from frontend.


## ADBMS final demo

1. Sign in as Account A, train a sample model and copy the Results URL and run UUID.
2. In a separate private browser window, sign in as Account B. Confirm its History excludes Account A's run and the copied Results URL cannot load that report.
3. In PostgreSQL, replace the example UUID below with the run UUID and show how the experiment relates to its trials and audit entry.

```sql
SELECT id, owner_name, report->>'dataset_name' AS dataset_name
FROM experiments WHERE id = '<run-uuid>';

SELECT trial_number, model, utility, rank
FROM ranked_models WHERE experiment_id = '<run-uuid>' ORDER BY rank;

SELECT action, created_at
FROM audit_logs WHERE experiment_id = '<run-uuid>';
```
