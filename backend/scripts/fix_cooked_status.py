"""
Cleanup script: fix meal plan entries that are still "planned" but already have
a linked rating with a cooked_on date.

For each such entry the script sets:
  - status  → "cooked"
  - cooked_at → the created_at timestamp of the earliest matching rating

Run from inside the backend directory:
    uv run python scripts/fix_cooked_status.py

Pass --dry-run to preview changes without writing to the database.
"""

import argparse
import asyncio
import sys
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

# Make sure the app package is importable when running from backend/
sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent.parent))

from app.database import AsyncSessionLocal  # noqa: E402
from app.models.meal_plan_entry import EntryStatusEnum, MealPlanEntry  # noqa: E402
from app.models.rating import Rating  # noqa: E402


async def fix_cooked_status(dry_run: bool) -> None:
    async with AsyncSessionLocal() as db:
        db: AsyncSession

        # Find all planned entries that have at least one rating with cooked_on set.
        # We join on meal_plan_entry_id (the explicit link) and pick the earliest
        # rating per entry so cooked_at reflects the first recorded cook event.
        result = await db.execute(
            select(
                MealPlanEntry,
                Rating,
            )
            .join(Rating, Rating.meal_plan_entry_id == MealPlanEntry.id)
            .where(
                MealPlanEntry.status == EntryStatusEnum.planned,
                Rating.cooked_on.is_not(None),
            )
            .order_by(MealPlanEntry.id, Rating.created_at.asc())
        )

        rows = result.all()

        if not rows:
            print("✓ No planned entries with cooked ratings found — nothing to do.")
            return

        # Deduplicate: keep only the earliest rating per entry
        seen: dict[str, tuple[MealPlanEntry, Rating]] = {}
        for entry, rating in rows:
            key = str(entry.id)
            if key not in seen:
                seen[key] = (entry, rating)

        print(f"Found {len(seen)} entry/entries to fix.\n")

        updated = 0
        for entry, rating in seen.values():
            # Use rating.created_at as the authoritative cooked timestamp.
            # If it's naive (no tzinfo), treat it as UTC.
            cooked_at: datetime = rating.created_at
            if cooked_at.tzinfo is None:
                cooked_at = cooked_at.replace(tzinfo=timezone.utc)

            print(
                f"  Entry {entry.id}"
                f"  recipe={entry.recipe_id}"
                f"  plan={entry.meal_plan_id}"
                f"  cooked_on={rating.cooked_on}"
                f"  rated_at={cooked_at.isoformat()}"
            )

            if not dry_run:
                entry.status = EntryStatusEnum.cooked
                entry.cooked_at = cooked_at
                updated += 1

        if dry_run:
            print(f"\n[dry-run] Would have updated {len(seen)} entry/entries. No changes written.")
        else:
            await db.commit()
            print(f"\n✓ Updated {updated} entry/entries.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fix planned entries that already have a cooked rating.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview changes without writing to the database.",
    )
    args = parser.parse_args()

    if args.dry_run:
        print("=== DRY RUN — no changes will be written ===\n")

    asyncio.run(fix_cooked_status(dry_run=args.dry_run))


if __name__ == "__main__":
    main()
