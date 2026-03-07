"""queue-based meal plan entries

Revision ID: 0002
Revises: 0001
Create Date: 2026-03-07 12:00:00.000000

"""

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add queue_order column
    op.add_column(
        "meal_plan_entries",
        sa.Column(
            "queue_order",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )
    # Add status column (VARCHAR, not a PG native enum)
    op.add_column(
        "meal_plan_entries",
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default=sa.text("'planned'"),
        ),
    )
    # Add cooked_at column
    op.add_column(
        "meal_plan_entries",
        sa.Column(
            "cooked_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )
    # Make day_of_week nullable
    op.alter_column(
        "meal_plan_entries",
        "day_of_week",
        nullable=True,
    )
    # Make meal_type nullable (queue-based entries don't require a meal type)
    op.alter_column(
        "meal_plan_entries",
        "meal_type",
        nullable=True,
    )

    # Backfill queue_order from existing day_of_week values
    # (montag=0, dienstag=1, mittwoch=2, donnerstag=3,
    #  freitag=4, samstag=5, sonntag=6)
    op.execute("""
        UPDATE meal_plan_entries
        SET queue_order = CASE day_of_week
            WHEN 'montag'     THEN 0
            WHEN 'dienstag'   THEN 1
            WHEN 'mittwoch'   THEN 2
            WHEN 'donnerstag' THEN 3
            WHEN 'freitag'    THEN 4
            WHEN 'samstag'    THEN 5
            WHEN 'sonntag'    THEN 6
            ELSE 0
        END
    """)

    # Add index on (meal_plan_id, queue_order) for efficient ordered loading
    op.create_index(
        "ix_meal_plan_entries_queue_order",
        "meal_plan_entries",
        ["meal_plan_id", "queue_order"],
    )


def downgrade() -> None:
    op.drop_index("ix_meal_plan_entries_queue_order", table_name="meal_plan_entries")

    # Restore day_of_week NOT NULL (backfill from queue_order)
    op.execute("""
        UPDATE meal_plan_entries
        SET day_of_week = CASE (queue_order % 7)
            WHEN 0 THEN 'montag'::day_of_week
            WHEN 1 THEN 'dienstag'::day_of_week
            WHEN 2 THEN 'mittwoch'::day_of_week
            WHEN 3 THEN 'donnerstag'::day_of_week
            WHEN 4 THEN 'freitag'::day_of_week
            WHEN 5 THEN 'samstag'::day_of_week
            ELSE 'sonntag'::day_of_week
        END
        WHERE day_of_week IS NULL
    """)
    op.alter_column("meal_plan_entries", "day_of_week", nullable=False)

    # Restore meal_type NOT NULL (backfill)
    op.execute("""
        UPDATE meal_plan_entries
        SET meal_type = 'mittagessen'::meal_type
        WHERE meal_type IS NULL
    """)
    op.alter_column("meal_plan_entries", "meal_type", nullable=False)

    op.drop_column("meal_plan_entries", "cooked_at")
    op.drop_column("meal_plan_entries", "status")
    op.drop_column("meal_plan_entries", "queue_order")
