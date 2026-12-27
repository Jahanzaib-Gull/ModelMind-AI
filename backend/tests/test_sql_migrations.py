from app.core.database import split_sql_statements


def test_split_sql_statements_ignores_semicolons_in_comments_and_literals():
    source = """-- Move audit records; preserve their IDs.
CREATE TABLE audit_logs (action text);
/* Ignore this; including a nested /* comment; */ block. */
INSERT INTO audit_logs VALUES ('it''s; retained');
DO $$ BEGIN RAISE NOTICE 'inside; body'; END $$;
"""

    statements = split_sql_statements(source)

    assert len(statements) == 3
    assert 'preserve their IDs.' in statements[0]
    assert statements[1].endswith(';')
    assert "'it''s; retained'" in statements[1]
    assert "NOTICE 'inside; body'" in statements[2]
