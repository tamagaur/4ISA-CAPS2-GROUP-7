"""scripts/local_pg.restore: a bytea value must reach COPY as Postgres hex. Written as Python's b'...' text it is refused, which made every backup
holding an uploaded month file (public.month_upload.content) impossible to restore (found 2026-12-04)."""
import pandas as pd

from scripts import local_pg


def test_bytes_become_postgres_hex_not_pythons_repr():
    assert local_pg._pg_bytea(b"a,b\n") == "\\x612c620a"
    assert local_pg._pg_bytea(memoryview(b"\x00\xff")) == "\\x00ff"


def test_a_missing_value_stays_missing():
    assert local_pg._pg_bytea(None) is None
    assert local_pg._pg_bytea(pd.NA) is None
