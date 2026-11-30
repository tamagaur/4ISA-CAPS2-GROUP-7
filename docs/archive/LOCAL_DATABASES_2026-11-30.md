# Local Postgres databases on 127.0.0.1:55432 (local/pg_throwaway), archived 2026-11-30

Server: PostgreSQL 17 from C:\Program Files\PostgreSQL\17\bin, data folder local/pg_throwaway (git-ignored), started by
`python -m scripts.local_pg start`. Groups as in INDEX.md: B kept, C proposed for removal, D unsure.

## Each database (read 2026-11-30, READ ONLY transactions; scratchpad script db_facts.py)

| Database | Group | MB | Tables (app, public, mart, demo) | Rows | Newest migration | Ledger rows | lp_run max | What made it |
|---|---|---|---|---|---|---|---|---|
| ssm_http_rehearsal | C | 507 | 66 | 656,281 | 0082_month_upload_and_batch_run.sql | 83 | n/a (UndefinedColumn) | scripts/month_load_http_rehearsal.py restores the same backup into it on every run (0082 applied there) |
| ssm_rehearsal | C | 507 | 64 | 656,221 | 0081_lock_down_every_schema.sql | 82 | n/a (UndefinedColumn) | scripts/month_load_rehearsal.py restores backups/full_backup_20261117T083516Z into it on every run |
| ssm_practice | D | 329 | 63 | 547,445 | 0074_views_real_rows_only.sql | 75 | n/a (UndefinedColumn) | the practice copy (CLAUDE.md rule 2, arrangement 3; scripts/local_pg.py practice) |
| ssm_spike | C | 296 | 64 | 650,771 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | rehearsal copy of kelvin/spike-cap (SPIKE-COPY, refused 2026-11-12; STATE.md SPIKE CAP block) |
| ssm_deconly | D | 295 | 64 | 650,769 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | no reference in any tracked file; by its contents a variant copy of the 2026-11-12 rehearsals |
| ssm_grain | C | 295 | 64 | 650,769 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | rehearsal copy for scripts/apply_calendar_grain.py (applied 2026-11-13; docs/CALENDAR_GRAIN_REHEARSAL.json) |
| ssm_gate | C | 289 | 64 | 650,767 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | rehearsal copy of kelvin/forecastability-gate (GATE-COPY, never live; STATE.md plan line) |
| ssm_gateonly | D | 289 | 64 | 650,757 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | no reference in any tracked file; by its contents a variant copy of the 2026-11-12 rehearsals |
| ssm_bundle | C | 255 | 64 | 599,126 | 0078_demo_row_level_security.sql | 79 | n/a (UndefinedColumn) | rehearsal copy for scripts/apply_final_bundle.py (applied 2026-11-11; docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md) |
| ssm_ui | C | 218 | 63 | 547,495 | 0074_views_real_rows_only.sql | 75 | n/a (UndefinedColumn) | scripts/data_management_app.py --db ssm_ui (a restored copy for the page; docs/MONTH_LOAD_RUNBOOK.md) |
| ssm_check | B | 204 | 64 | 650,827 | 0081_lock_down_every_schema.sql | 82 | n/a (UndefinedColumn) | scripts/check_copy.py make (restore of backups/mumbai_4schemas_20261130T094630Z.dump); read by scripts/check.sh |
| ssm_challenger | D | 178 | 64 | 551,995 | 0076_forecast_challenger.sql | 77 | n/a (UndefinedColumn) | docs/CHALLENGER_FORECAST.md:107: the challenger forecast rows are stored on this copy only |
| ssm_local | D | 176 | 63 | 547,443 | 0074_views_real_rows_only.sql | 75 | n/a (UndefinedColumn) | scripts/local_pg.py default database; the practice copy is built from it (CLAUDE.md rule 2, arrangement 3) |

## Unilever plan of the newest cycles in each database (read 2026-11-30, mart.planning_mart, the invariant tests' filter)

| Database | Cycle | Rows | Pieces | Cycle | Rows | Pieces |
|---|---|---|---|---|---|---|
| ssm_http_rehearsal | 2026-04-01 | 131 | 1,016,754 | 2026-05-01 | 138 | 985,960 |
| ssm_rehearsal | 2026-04-01 | 131 | 1,016,754 | 2026-05-01 | 138 | 985,960 |
| ssm_practice | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 109 | 435,988 |
| ssm_spike | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 116 | 295,210 |
| ssm_deconly | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 115 | 337,480 |
| ssm_grain | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 115 | 330,212 |
| ssm_gate | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 114 | 335,800 |
| ssm_gateonly | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 109 | 344,344 |
| ssm_bundle | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 110 | 378,700 |
| ssm_ui | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 109 | 435,988 |
| ssm_check | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 115 | 330,212 |
| ssm_challenger | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 109 | 435,988 |
| ssm_local | 2026-02-01 | 15 | 121,392 | 2026-03-01 | 109 | 435,988 |

Totals (2026-11-30): B 204 MB, C 2,367 MB, D 1,267 MB; the write-ahead log (local/pg_throwaway/pg_wal,
1,025 MB on 2026-11-30) is the server's own and is never deleted by hand: after a database is dropped, a CHECKPOINT lets the server
recycle it. A database here is removed only with `DROP DATABASE <name>` on 127.0.0.1:55432, never by deleting files.
