"""plan active status and remove week constraint

Revision ID: 0003
Revises: 0002
Create Date: 2026-03-24 12:00:00.000000

"""

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add name column (nullable)
    op.add_column("meal_plans", sa.Column("name", sa.String(255), nullable=True))

    # Add is_active column (not null, default false)
    op.add_column(
        "meal_plans",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="false"),
    )

    # Backfill name from week_start for existing rows
    op.execute(
        "UPDATE meal_plans SET name = 'KW ' || TO_CHAR(week_start, 'IW IYYY') "
        "WHERE name IS NULL AND week_start IS NOT NULL"
    )

    # Make week_start nullable
    op.alter_column("meal_plans", "week_start", nullable=True)

    # Drop unique constraint on week_start
    op.drop_constraint("meal_plans_week_start_key", "meal_plans", type_="unique")


def downgrade() -> None:
    # Restore unique constraint (may fail if duplicates exist, but best effort)
    op.create_unique_constraint("meal_plans_week_start_key", "meal_plans", ["week_start"])

    # Make week_start not null again (fill nulls with created_at date first)
    op.execute(
        "UPDATE meal_plans SET week_start = created_at::date WHERE week_start IS NULL"
    )
    op.alter_column("meal_plans", "week_start", nullable=False)

    # Drop added columns
    op.drop_column("meal_plans", "is_active")
    op.drop_column("meal_plans", "name")
