"""Persist each user's selected preferred language.

Revision ID: 0003_user_preferred_language
Revises: 0002_tts_cache_audio
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_user_preferred_language"
down_revision = "0002_tts_cache_audio"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("preferred_language", sa.String(length=8), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "preferred_language")
