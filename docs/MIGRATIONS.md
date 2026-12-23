# Migrations

Run `uv run atlas migrate`. It applies any missing migration and is safe to repeat.

| Revision | Change | Effect on data |
|---|---|---|
| 0001 | Full first schema | New database |
| 0002 | Adds `learning_progress` for signed-in learners | None. Adds one table |
| 0003 | `dataset_versions.release_date` from 20 to 80 characters | None. PostgreSQL only, because SQLite does not enforce text lengths |

## Upgrade

1. Stop the API.
2. Copy the database. For SQLite, copy `data/atlas.db` with its `-wal` and `-shm` files. For PostgreSQL, use `pg_dump`.
3. Run `uv run atlas migrate` on the copy first, then on the real database.
4. Run `uv run atlas seed --quiet`. It updates seeded records in place and does not touch accounts, assessments or progress.

Going back a revision removes what it added. Undoing 0002 deletes learning progress.

This database is separate from the Chemical Atlas. No migration reads or converts a Chemical database.
