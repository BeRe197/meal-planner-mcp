"""add recipe image_path

Revision ID: 0004
Revises: 0003
Create Date: 2026-04-05 12:00:00.000000

"""

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("recipes", sa.Column("image_path", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("recipes", "image_path")
