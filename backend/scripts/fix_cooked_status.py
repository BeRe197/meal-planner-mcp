"""
Cleanup script: fix meal plan entries that are still "planned" but already have
a rating with a cooked_on date.

Two cases are handled:

  1. EXPLICIT LINK — rating.meal_plan_entry_id points directly to the entry.
     These are ratings created after the auto-linking feature was added.

  2. RECIPE MATCH — rating.meal_plan_entry_id is NULL, but rating.recipe_id
     matches the entry's recipe_id and rating.cooked_on is set.
     These are historical ratings created before auto-linking existed.
     The script also backfills rating.meal_plan_entry_id for these.

For each matched entry the script sets:
  - entry.status   → "cooked"
  - entry.cooked_at → rating.created_at (the timestamp the rating was submitted)

And for case 2:
  - rating.meal_plan_entry_id → entry.id  (backfill the link)

Run from inside the backend container:
    python scripts/fix_cooked_status.py [--dry-run]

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


def _as_utc(dt: datetime) -> datetime:
    """Return dt with UTC tzinfo, adding it if the datetime is naive."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


async def fix_cooked_status(dry_run: bool) -> None:
    async with AsyncSessionLocal() as db:
        db: AsyncSession

        # ── Case 1: explicit link via meal_plan_entry_id ──────────────────────
        explicit_result = await db.execute(
            select(MealPlanEntry, Rating)
            .join(Rating, Rating.meal_plan_entry_id == MealPlanEntry.id)
            .where(
                MealPlanEntry.status == EntryStatusEnum.planned,
                Rating.cooked_on.is_not(None),
            )
            .order_by(MealPlanEntry.id, Rating.created_at.asc())
        )
        explicit_rows = explicit_result.all()

        # Deduplicate: keep the earliest rating per entry
        explicit: dict[str, tuple[MealPlanEntry, Rating]] = {}
        for entry, rating in explicit_rows:
            if str(entry.id) not in explicit:
                explicit[str(entry.id)] = (entry, rating)

        # ── Case 2: recipe-level match, rating has no entry link yet ─────────
        # Load all planned entries not already covered by case 1
        planned_result = await db.execute(
            select(MealPlanEntry).where(MealPlanEntry.status == EntryStatusEnum.planned)
        )
        all_planned = planned_result.scalars().all()

        # recipe_id → list of planned entries for that recipe
        entries_by_recipe: dict[str, list[MealPlanEntry]] = {}
        for entry in all_planned:
            if str(entry.id) in explicit:
                continue  # already handled by case 1
            entries_by_recipe.setdefault(str(entry.recipe_id), []).append(entry)

        recipe_match: dict[str, tuple[MealPlanEntry, Rating]] = {}

        if entries_by_recipe:
            # Find unlinked ratings (no meal_plan_entry_id) with cooked_on set
            # whose recipe_id matches one of our planned entries
            import uuid  # noqa: PLC0415
            recipe_ids = [uuid.UUID(r) for r in entries_by_recipe]

            unlinked_result = await db.execute(
                select(Rating)
                .where(
                    Rating.meal_plan_entry_id.is_(None),
                    Rating.cooked_on.is_not(None),
                    Rating.recipe_id.in_(recipe_ids),
                )
                .order_by(Rating.recipe_id, Rating.created_at.asc())
            )
            unlinked_ratings = unlinked_result.scalars().all()

            # Map: recipe_id → earliest unlinked rating
            earliest_rating_by_recipe: dict[str, Rating] = {}
            for rating in unlinked_ratings:
                key = str(rating.recipe_id)
                if key not in earliest_rating_by_recipe:
                    earliest_rating_by_recipe[key] = rating

            for recipe_key, rating in earliest_rating_by_recipe.items():
                candidates = entries_by_recipe[recipe_key]
                # Pick the entry with the lowest queue_order as the best match
                candidates.sort(key=lambda e: e.queue_order)
                entry = candidates[0]
                recipe_match[str(entry.id)] = (entry, rating)

        # ── Report + apply ────────────────────────────────────────────────────
        total = len(explicit) + len(recipe_match)

        if total == 0:
            print("✓ No planned entries with cooked ratings found — nothing to do.")
            return

        print(f"Found {total} entry/entries to fix.\n")

        updated = 0

        def _print_and_apply(
            entry: MealPlanEntry,
            rating: Rating,
            label: str,
            backfill_link: bool,
        ) -> None:
            nonlocal updated
            cooked_at = _as_utc(rating.created_at)
            print(
                f"  [{label}] Entry {entry.id}"
                f"  recipe={entry.recipe_id}"
                f"  plan={entry.meal_plan_id}"
                f"  cooked_on={rating.cooked_on}"
                f"  rated_at={cooked_at.isoformat()}"
                + (f"  rating={rating.id}" if backfill_link else "")
            )
            if not dry_run:
                entry.status = EntryStatusEnum.cooked
                entry.cooked_at = cooked_at
                if backfill_link:
                    rating.meal_plan_entry_id = entry.id
                updated += 1

        if explicit:
            print(f"── Explicit link ({len(explicit)}) ──────────────────────────────")
            for entry, rating in explicit.values():
                _print_and_apply(entry, rating, "explicit", backfill_link=False)

        if recipe_match:
            print(f"\n── Recipe match / backfill ({len(recipe_match)}) ──────────────────")
            for entry, rating in recipe_match.values():
                _print_and_apply(entry, rating, "recipe ", backfill_link=True)

        if dry_run:
            print(f"\n[dry-run] Would have updated {total} entry/entries. No changes written.")
        else:
            await db.commit()
            print(f"\n✓ Updated {updated} entry/entries.")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fix planned meal plan entries that already have a cooked rating."
    )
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
