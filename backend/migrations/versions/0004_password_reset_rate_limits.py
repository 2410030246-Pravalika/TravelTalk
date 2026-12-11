"""Persist password-reset request rate-limit buckets.

Revision ID: 0004_password_reset_rate_limits
Revises: 0003_user_preferred_language
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_password_reset_rate_limits"
down_revision = "0003_user_preferred_language"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "password_reset_rate_limits",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_reset_rate_key_created",
        "password_reset_rate_limits",
        ["key_hash", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_reset_rate_key_created", table_name="password_reset_rate_limits")
    op.drop_table("password_reset_rate_limits")
