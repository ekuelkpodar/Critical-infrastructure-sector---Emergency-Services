"""room for a publisher's release note, such as "2023 table: May 2024 (preliminary)"

SQLite does not enforce text lengths, and rebuilding a referenced table there risks its child rows, so only
databases that enforce the length are altered.

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if op.get_bind().dialect.name != "sqlite":
        op.alter_column("dataset_versions", "release_date", existing_type=sa.String(20), type_=sa.String(80))


def downgrade() -> None:
    if op.get_bind().dialect.name != "sqlite":
        op.alter_column("dataset_versions", "release_date", existing_type=sa.String(80), type_=sa.String(20), postgresql_using="left(release_date, 20)")
