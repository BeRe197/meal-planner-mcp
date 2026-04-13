from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastmcp import FastMCP
from sqlalchemy import func, select

from app.database import AsyncSessionLocal
from app.models.ingredient import Ingredient
from app.models.meal_plan import MealPlan
from app.models.meal_plan_entry import MealPlanEntry, MealTypeEnum
from app.models.rating import Rating
from app.models.recipe import DifficultyEnum, Recipe
from app.models.recipe_ingredient import RecipeIngredient
from app.services.images import download_and_save_image

logger = __import__("logging").getLogger(__name__)

mcp = FastMCP("Meal Planner")


# ---------------------------------------------------------------------------
# Private helpers (called by both tools and resources)
# ---------------------------------------------------------------------------


async def _fetch_all_recipes() -> list[dict[str, Any]]:
    async with AsyncSessionLocal() as db:
        # Active recipes with avg rating
        result = await db.execute(
            select(
                Recipe,
                func.avg(Rating.score).label("avg_rating"),
                func.count(Rating.id).label("rating_count"),
            )
            .outerjoin(Rating, Rating.recipe_id == Recipe.id)
            .where(Recipe.is_active.is_(True))
            .group_by(Recipe.id)
            .order_by(Recipe.name)
        )
        rows = result.all()

        # Last cooked date per recipe
        cooked_result = await db.execute(
            select(Rating.recipe_id, func.max(Rating.cooked_on).label("last_cooked"))
            .where(Rating.cooked_on.isnot(None))
            .group_by(Rating.recipe_id)
        )
        last_cooked_map: dict[uuid.UUID, str | None] = {
            r: d for r, d in cooked_result.all()
        }

        out = []
        for recipe, avg_rating, rating_count in rows:
            out.append(
                {
                    "id": str(recipe.id),
                    "name": recipe.name,
                    "tags": recipe.tags or [],
                    "difficulty": recipe.difficulty.value if recipe.difficulty else None,
                    "prep_time_minutes": recipe.prep_time_minutes,
                    "cook_time_minutes": recipe.cook_time_minutes,
                    "servings": recipe.servings,
                    "avg_rating": round(float(avg_rating), 2) if avg_rating else None,
                    "rating_count": int(rating_count),
                    "last_cooked": str(last_cooked_map.get(recipe.id, "")) or None,
                    "has_image": recipe.image_path is not None,
                }
            )
        return out


async def _fetch_preferences_summary() -> dict[str, Any]:
    async with AsyncSessionLocal() as db:
        # All ratings with recipe info
        result = await db.execute(
            select(
                Recipe.id,
                Recipe.name,
                Recipe.tags,
                Rating.score,
                Rating.comment,
                Rating.cooked_on,
            )
            .join(Rating, Rating.recipe_id == Recipe.id)
            .where(Recipe.is_active.is_(True))
            .order_by(Rating.created_at.desc())
        )
        rows = result.all()

        # Rated recipes summary
        recipe_ratings: dict[uuid.UUID, dict[str, Any]] = {}
        for recipe_id, name, tags, score, comment, cooked_on in rows:
            if recipe_id not in recipe_ratings:
                recipe_ratings[recipe_id] = {
                    "name": name,
                    "tags": tags or [],
                    "scores": [],
                    "comments": [],
                    "cook_dates": [],
                }
            entry = recipe_ratings[recipe_id]
            entry["scores"].append(score)
            if comment:
                entry["comments"].append(comment)
            if cooked_on:
                entry["cook_dates"].append(str(cooked_on))

        top_rated = []
        low_rated = []
        tag_freq: dict[str, int] = {}
        cook_freq: dict[str, int] = {}

        for recipe_id, data in recipe_ratings.items():
            avg = sum(data["scores"]) / len(data["scores"])
            cook_count = len(data["cook_dates"])
            summary = {
                "id": str(recipe_id),
                "name": data["name"],
                "avg_rating": round(avg, 2),
                "rating_count": len(data["scores"]),
                "recent_comments": data["comments"][:3],
                "cook_count": cook_count,
            }
            if avg >= 4.0:
                top_rated.append(summary)
            if avg <= 2.0:
                low_rated.append(summary)
            for tag in data["tags"]:
                tag_freq[tag] = tag_freq.get(tag, 0) + cook_count
            cook_freq[data["name"]] = cook_count

        top_rated.sort(key=lambda x: x["avg_rating"], reverse=True)
        low_rated.sort(key=lambda x: x["avg_rating"])

        # Unrated active recipes
        rated_ids = list(recipe_ratings.keys())
        unrated_result = await db.execute(
            select(Recipe.name)
            .where(Recipe.is_active.is_(True))
            .where(Recipe.id.notin_(rated_ids) if rated_ids else Recipe.id.isnot(None))
        )
        unrated = [row[0] for row in unrated_result.all()]

        # Top tags by cook frequency
        sorted_tags = sorted(tag_freq.items(), key=lambda x: x[1], reverse=True)
        # Top cooked recipes
        sorted_cooks = sorted(cook_freq.items(), key=lambda x: x[1], reverse=True)

        return {
            "top_rated": top_rated[:10],
            "low_rated": low_rated[:5],
            "tag_frequency": dict(sorted_tags[:15]),
            "most_cooked": dict(sorted_cooks[:10]),
            "unrated_recipes": unrated,
        }


# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------


@mcp.tool()
async def get_all_recipes() -> list[dict[str, Any]]:
    """Return all active recipes with name, tags, difficulty, avg_rating, rating_count, and last_cooked date."""
    return await _fetch_all_recipes()


@mcp.tool()
async def get_recipe_details(recipe_id: str) -> dict[str, Any]:
    """Return full details of a recipe including ingredients and all ratings.

    Args:
        recipe_id: UUID of the recipe.
    """
    try:
        rid = uuid.UUID(recipe_id.strip())
    except ValueError:
        return {"error": f"Invalid recipe_id format: {recipe_id!r}. Must be a UUID string like '123e4567-e89b-12d3-a456-426614174000'."}
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Recipe).where(Recipe.id == rid, Recipe.is_active.is_(True))
        )
        recipe = result.scalar_one_or_none()
        if recipe is None:
            return {"error": f"Recipe {recipe_id} not found"}

        # Ingredients
        ing_result = await db.execute(
            select(RecipeIngredient, Ingredient.name.label("ingredient_name"))
            .join(Ingredient, RecipeIngredient.ingredient_id == Ingredient.id)
            .where(RecipeIngredient.recipe_id == rid)
        )
        ingredients = [
            {
                "ingredient": ing_name,
                "amount": ri.amount,
                "unit": ri.unit,
                "notes": ri.notes,
            }
            for ri, ing_name in ing_result.all()
        ]

        # Ratings
        rating_result = await db.execute(
            select(Rating)
            .where(Rating.recipe_id == rid)
            .order_by(Rating.created_at.desc())
        )
        ratings = [
            {
                "score": r.score,
                "comment": r.comment,
                "cooked_on": str(r.cooked_on) if r.cooked_on else None,
                "created_at": str(r.created_at),
            }
            for r in rating_result.scalars().all()
        ]

        avg_rating = (
            sum(r["score"] for r in ratings) / len(ratings) if ratings else None
        )

        return {
            "id": str(recipe.id),
            "name": recipe.name,
            "description": recipe.description,
            "servings": recipe.servings,
            "prep_time_minutes": recipe.prep_time_minutes,
            "cook_time_minutes": recipe.cook_time_minutes,
            "difficulty": recipe.difficulty.value if recipe.difficulty else None,
            "instructions": recipe.instructions or [],
            "tags": recipe.tags or [],
            "source": recipe.source,
            "image_path": recipe.image_path,
            "ingredients": ingredients,
            "ratings": ratings,
            "avg_rating": round(avg_rating, 2) if avg_rating else None,
            "rating_count": len(ratings),
        }


@mcp.tool()
async def get_meal_history(weeks: int = 8) -> list[dict[str, Any]]:
    """Return the last N weeks of meal plans with recipe names, days, and ratings.

    Args:
        weeks: Number of past weeks to return (default 8).
    """
    cutoff = datetime.now(tz=timezone.utc) - timedelta(weeks=weeks)
    async with AsyncSessionLocal() as db:
        plans_result = await db.execute(
            select(MealPlan)
            .where(MealPlan.created_at >= cutoff)
            .order_by(MealPlan.created_at.desc())
        )
        plans = plans_result.scalars().all()

        if not plans:
            return []

        plan_ids = [p.id for p in plans]

        # Load all entries for these plans at once
        entries_result = await db.execute(
            select(MealPlanEntry, Recipe.name.label("recipe_name"))
            .join(Recipe, MealPlanEntry.recipe_id == Recipe.id)
            .where(MealPlanEntry.meal_plan_id.in_(plan_ids))
            .order_by(MealPlanEntry.queue_order)
        )
        entry_rows = entries_result.all()

        # Ratings keyed by meal_plan_entry_id
        entry_ids = [e.id for e, _ in entry_rows]
        ratings_map: dict[uuid.UUID, dict[str, Any]] = {}
        if entry_ids:
            ratings_result = await db.execute(
                select(Rating).where(
                    Rating.meal_plan_entry_id.in_(entry_ids)
                )
            )
            for r in ratings_result.scalars().all():
                if r.meal_plan_entry_id:
                    ratings_map[r.meal_plan_entry_id] = {
                        "score": r.score,
                        "comment": r.comment,
                    }

        # Group entries by plan
        entries_by_plan: dict[uuid.UUID, list[dict[str, Any]]] = {
            p.id: [] for p in plans
        }
        for entry, recipe_name in entry_rows:
            rating = ratings_map.get(entry.id)
            entries_by_plan[entry.meal_plan_id].append(
                {
                    "order": entry.queue_order,
                    "status": entry.status,
                    "day": entry.day_of_week.value if entry.day_of_week else None,
                    "meal_type": entry.meal_type.value if entry.meal_type else None,
                    "recipe_name": recipe_name,
                    "recipe_id": str(entry.recipe_id),
                    "planned_servings": entry.planned_servings,
                    "cooked_at": str(entry.cooked_at) if entry.cooked_at else None,
                    "rating": rating,
                }
            )

        return [
            {
                "id": str(plan.id),
                "name": plan.name,
                "is_active": plan.is_active,
                "created_at": plan.created_at.isoformat() if plan.created_at else None,
                "week_start": str(plan.week_start) if plan.week_start else None,
                "servings": plan.servings,
                "notes": plan.notes,
                "generated_by": plan.generated_by,
                "entries": entries_by_plan[plan.id],
            }
            for plan in plans
        ]


@mcp.tool()
async def get_rating_summary() -> list[dict[str, Any]]:
    """Return all recipes sorted by average rating with rating counts and recent comments."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(
                Rating.recipe_id,
                Recipe.name.label("recipe_name"),
                func.avg(Rating.score).label("avg_score"),
                func.count(Rating.id).label("rating_count"),
            )
            .join(Recipe, Rating.recipe_id == Recipe.id)
            .where(Recipe.is_active.is_(True))
            .group_by(Rating.recipe_id, Recipe.name)
            .order_by(func.avg(Rating.score).desc())
        )
        rows = result.all()

        # Recent comments per recipe (up to 3)
        recipe_ids = [r.recipe_id for r in rows]
        comments_map: dict[uuid.UUID, list[str]] = {rid: [] for rid in recipe_ids}
        if recipe_ids:
            comments_result = await db.execute(
                select(Rating.recipe_id, Rating.comment)
                .where(
                    Rating.recipe_id.in_(recipe_ids),
                    Rating.comment.isnot(None),
                )
                .order_by(Rating.created_at.desc())
            )
            for recipe_id, comment in comments_result.all():
                if comment and len(comments_map[recipe_id]) < 3:
                    comments_map[recipe_id].append(comment)

        return [
            {
                "recipe_id": str(recipe_id),
                "recipe_name": recipe_name,
                "avg_score": round(float(avg_score), 2),
                "rating_count": int(rating_count),
                "recent_comments": comments_map[recipe_id],
            }
            for recipe_id, recipe_name, avg_score, rating_count in rows
        ]


@mcp.tool()
async def create_meal_plan(
    name: str,
    entries: list[dict[str, Any]],
    notes: str = "",
    is_active: bool = False,
) -> str:
    """Create a new meal plan.

    Args:
        name: A descriptive name for the plan (e.g. "Woche März", "Schnelle Gerichte").
        entries: List of entries, each with keys:
            - recipe_id: UUID string of the recipe
            - order: 0-based position in the queue (optional, auto-assigned if omitted)
            - servings: number of servings (optional, defaults to plan servings)
            - meal_type: meal type in German (frühstück, mittagessen, abendessen) — defaults to abendessen
        notes: Optional notes for the meal plan.
        is_active: Whether the plan is immediately active (default false).

    Returns:
        Confirmation message with the new meal plan ID, or an error message.
    """
    async with AsyncSessionLocal() as db:
        plan = MealPlan(
            name=name or None,
            servings=2,
            notes=notes or None,
            generated_by="Claude",
            is_active=is_active,
        )
        db.add(plan)
        await db.flush()

        for i, ec in enumerate(entries):
            try:
                meal_type_raw = ec.get("meal_type", "abendessen").lower()
                # Handle umlaut variant
                if meal_type_raw in ("frühstück", "fruehstueck", "fruhstuck"):
                    meal_type_raw = MealTypeEnum.fruehstueck.value
                meal_type_enum = MealTypeEnum(meal_type_raw)
            except ValueError:
                meal_type_enum = MealTypeEnum.abendessen

            try:
                recipe_id = uuid.UUID(ec["recipe_id"])
            except (KeyError, ValueError):
                await db.rollback()
                return f"Error: Invalid recipe_id '{ec.get('recipe_id')}'."

            # Verify recipe exists
            r_result = await db.execute(
                select(Recipe).where(Recipe.id == recipe_id, Recipe.is_active.is_(True))
            )
            if r_result.scalar_one_or_none() is None:
                await db.rollback()
                return f"Error: Recipe {recipe_id} not found or inactive."

            db.add(
                MealPlanEntry(
                    meal_plan_id=plan.id,
                    recipe_id=recipe_id,
                    meal_type=meal_type_enum,
                    planned_servings=ec.get("servings"),
                    queue_order=ec.get("order", i),
                )
            )

        await db.commit()
        return f"Meal plan '{name}' created successfully. ID: {plan.id}"


@mcp.tool()
async def add_recipe(
    name: str,
    description: str,
    servings: int,
    prep_time_minutes: int,
    cook_time_minutes: int,
    difficulty: str,
    instructions: list[str],
    ingredients: list[dict[str, Any]],
    tags: list[str] | None = None,
    image_url: str | None = None,
) -> str:
    """Create a new recipe. Missing ingredients are created automatically.

    Args:
        name: Recipe name.
        description: Short description.
        servings: Default number of servings.
        prep_time_minutes: Preparation time in minutes.
        cook_time_minutes: Cooking time in minutes.
        difficulty: One of 'einfach', 'mittel', 'schwer'.
        instructions: Ordered list of instruction strings.
        ingredients: List of ingredient dicts with keys:
            - name: ingredient name (case-insensitive match to existing)
            - amount: numeric amount (optional)
            - unit: unit string like 'g', 'ml', 'EL' (optional)
            - notes: preparation notes (optional)
        tags: Optional list of tag strings.
        image_url: Optional URL to download a recipe image from.

    Returns:
        Confirmation message with new recipe ID, or error message.
    """
    try:
        diff_enum = DifficultyEnum(difficulty.lower())
    except ValueError:
        valid = [d.value for d in DifficultyEnum]
        return f"Error: Invalid difficulty '{difficulty}'. Valid values: {valid}"

    async with AsyncSessionLocal() as db:
        # Check for duplicate name
        dup = await db.execute(
            select(Recipe).where(
                Recipe.name.ilike(name), Recipe.is_active.is_(True)
            )
        )
        if dup.scalar_one_or_none() is not None:
            return f"Error: An active recipe named '{name}' already exists."

        recipe = Recipe(
            name=name,
            description=description,
            servings=servings,
            prep_time_minutes=prep_time_minutes,
            cook_time_minutes=cook_time_minutes,
            difficulty=diff_enum,
            instructions=instructions,
            tags=tags or [],
            source="Claude",
        )
        db.add(recipe)
        await db.flush()

        for ing_data in ingredients:
            ing_name: str = ing_data["name"]

            # Case-insensitive lookup or create
            ing_result = await db.execute(
                select(Ingredient).where(Ingredient.name.ilike(ing_name))
            )
            ingredient = ing_result.scalar_one_or_none()
            if ingredient is None:
                ingredient = Ingredient(name=ing_name)
                db.add(ingredient)
                await db.flush()

            db.add(
                RecipeIngredient(
                    recipe_id=recipe.id,
                    ingredient_id=ingredient.id,
                    amount=ing_data.get("amount"),
                    unit=ing_data.get("unit"),
                    notes=ing_data.get("notes"),
                )
            )

        await db.commit()

        # Download image if URL provided
        image_note = ""
        if image_url:
            try:
                image_path = await download_and_save_image(recipe.id, image_url)
                recipe.image_path = image_path
                await db.commit()
            except Exception as e:
                logger.warning("Image download failed for recipe %s: %s", recipe.id, e)
                image_note = f" (Image download failed: {e})"

        return f"Recipe '{name}' created successfully. ID: {recipe.id}{image_note}"


@mcp.tool()
async def update_recipe(
    recipe_id: str,
    name: str | None = None,
    description: str | None = None,
    servings: int | None = None,
    prep_time_minutes: int | None = None,
    cook_time_minutes: int | None = None,
    difficulty: str | None = None,
    instructions: list[str] | None = None,
    tags: list[str] | None = None,
    ingredients: list[dict[str, Any]] | None = None,
    image_url: str | None = None,
) -> str:
    """Update an existing recipe. Only provided fields are changed.

    Args:
        recipe_id: UUID of the recipe to update.
        name: New recipe name (must be unique).
        description: Short description.
        servings: Default number of servings.
        prep_time_minutes: Preparation time in minutes.
        cook_time_minutes: Cooking time in minutes.
        difficulty: One of 'einfach', 'mittel', 'schwer'.
        instructions: Ordered list of instruction strings (replaces existing).
        tags: List of tag strings (replaces existing).
        ingredients: If provided, replaces all existing ingredients. List of
            dicts with keys:
            - name: ingredient name (case-insensitive match to existing)
            - amount: numeric amount (optional)
            - unit: unit string like 'g', 'ml', 'EL' (optional)
            - notes: preparation notes (optional)
        image_url: URL to download a new recipe image from.

    Returns:
        Confirmation message, or error message.
    """
    try:
        parsed_id = uuid.UUID(recipe_id)
    except ValueError:
        return f"Error: Invalid recipe_id '{recipe_id}'."

    diff_enum: DifficultyEnum | None = None
    if difficulty is not None:
        try:
            diff_enum = DifficultyEnum(difficulty.lower())
        except ValueError:
            valid = [d.value for d in DifficultyEnum]
            return f"Error: Invalid difficulty '{difficulty}'. Valid values: {valid}"

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Recipe).where(Recipe.id == parsed_id, Recipe.is_active.is_(True))
        )
        recipe = result.scalar_one_or_none()
        if recipe is None:
            return f"Error: No active recipe found with ID '{recipe_id}'."

        if name is not None:
            dup = await db.execute(
                select(Recipe).where(
                    Recipe.name.ilike(name),
                    Recipe.is_active.is_(True),
                    Recipe.id != parsed_id,
                )
            )
            if dup.scalar_one_or_none() is not None:
                return f"Error: An active recipe named '{name}' already exists."

        # Apply scalar updates
        scalar_updates: dict[str, Any] = {}
        if name is not None:
            scalar_updates["name"] = name
        if description is not None:
            scalar_updates["description"] = description
        if servings is not None:
            scalar_updates["servings"] = servings
        if prep_time_minutes is not None:
            scalar_updates["prep_time_minutes"] = prep_time_minutes
        if cook_time_minutes is not None:
            scalar_updates["cook_time_minutes"] = cook_time_minutes
        if diff_enum is not None:
            scalar_updates["difficulty"] = diff_enum
        if instructions is not None:
            scalar_updates["instructions"] = instructions
        if tags is not None:
            scalar_updates["tags"] = tags

        for field, value in scalar_updates.items():
            setattr(recipe, field, value)

        if ingredients is not None:
            existing = await db.execute(
                select(RecipeIngredient).where(RecipeIngredient.recipe_id == parsed_id)
            )
            for ri in existing.scalars().all():
                await db.delete(ri)
            await db.flush()

            for ing_data in ingredients:
                ing_name: str = ing_data["name"]
                ing_result = await db.execute(
                    select(Ingredient).where(Ingredient.name.ilike(ing_name))
                )
                ingredient = ing_result.scalar_one_or_none()
                if ingredient is None:
                    ingredient = Ingredient(name=ing_name)
                    db.add(ingredient)
                    await db.flush()

                db.add(
                    RecipeIngredient(
                        recipe_id=parsed_id,
                        ingredient_id=ingredient.id,
                        amount=ing_data.get("amount"),
                        unit=ing_data.get("unit"),
                        notes=ing_data.get("notes"),
                    )
                )

        await db.commit()

        image_note = ""
        if image_url:
            try:
                image_path = await download_and_save_image(recipe.id, image_url)
                recipe.image_path = image_path
                await db.commit()
            except Exception as e:
                logger.warning("Image download failed for recipe %s: %s", recipe.id, e)
                image_note = f" (Image download failed: {e})"

        return f"Recipe '{recipe.name}' updated successfully. ID: {recipe.id}{image_note}"


@mcp.tool()
async def search_recipes(
    query: str = "",
    tags: list[str] | None = None,
    max_minutes: int | None = None,
) -> list[dict[str, Any]]:
    """Search active recipes by name query, tags, and/or max total time.

    Args:
        query: Substring to search in recipe names (case-insensitive).
        tags: List of tags; recipes must match ALL provided tags.
        max_minutes: Maximum total time (prep + cook) in minutes.

    Returns:
        List of matching recipes with basic info.
    """
    async with AsyncSessionLocal() as db:
        stmt = select(Recipe).where(Recipe.is_active.is_(True))
        if query:
            stmt = stmt.where(Recipe.name.ilike(f"%{query}%"))
        if tags:
            for tag in tags:
                stmt = stmt.where(Recipe.tags.contains([tag]))
        if max_minutes is not None:
            stmt = stmt.where(
                (Recipe.prep_time_minutes + Recipe.cook_time_minutes) <= max_minutes
            )
        result = await db.execute(stmt.order_by(Recipe.name))
        recipes = result.scalars().all()

        recipe_ids = [r.id for r in recipes]

        # Ratings
        ratings_map: dict[uuid.UUID, tuple[float | None, int]] = {
            rid: (None, 0) for rid in recipe_ids
        }
        if recipe_ids:
            ratings_result = await db.execute(
                select(
                    Rating.recipe_id,
                    func.avg(Rating.score).label("avg_rating"),
                    func.count(Rating.id).label("rating_count"),
                )
                .where(Rating.recipe_id.in_(recipe_ids))
                .group_by(Rating.recipe_id)
            )
            for recipe_id, avg_rating, rating_count in ratings_result.all():
                avg = float(avg_rating) if avg_rating is not None else None
                ratings_map[recipe_id] = (avg, int(rating_count))

        return [
            {
                "id": str(r.id),
                "name": r.name,
                "tags": r.tags or [],
                "difficulty": r.difficulty.value if r.difficulty else None,
                "prep_time_minutes": r.prep_time_minutes,
                "cook_time_minutes": r.cook_time_minutes,
                "avg_rating": round(avg, 2) if (avg := ratings_map[r.id][0]) else None,
                "rating_count": ratings_map[r.id][1],
                "has_image": r.image_path is not None,
            }
            for r in recipes
        ]


@mcp.tool()
async def get_preferences_summary() -> dict[str, Any]:
    """Return a structured summary of cooking preferences based on ratings history.

    Includes top-rated recipes (≥4), low-rated recipes (≤2), tag frequency,
    most-cooked recipes, and unrated recipes.
    """
    return await _fetch_preferences_summary()


# ---------------------------------------------------------------------------
# Resources
# ---------------------------------------------------------------------------


@mcp.resource("preferences://summary")
async def preferences_summary_resource() -> str:
    """Cooking preferences summary as readable text."""
    data = await _fetch_preferences_summary()

    lines = ["# Meal Planner Preferences Summary", ""]

    lines.append("## Top-Rated Recipes (avg ≥ 4.0)")
    if data["top_rated"]:
        for r in data["top_rated"]:
            comments = (
                "; ".join(r["recent_comments"]) if r["recent_comments"] else "—"
            )
            lines.append(
                f"- {r['name']} (avg {r['avg_rating']}, {r['rating_count']}x rated,"
                f" cooked {r['cook_count']}x) — {comments}"
            )
    else:
        lines.append("- None yet")

    lines.append("")
    lines.append("## Low-Rated Recipes (avg ≤ 2.0)")
    if data["low_rated"]:
        for r in data["low_rated"]:
            comments = (
                "; ".join(r["recent_comments"]) if r["recent_comments"] else "—"
            )
            lines.append(
                f"- {r['name']} (avg {r['avg_rating']}, {r['rating_count']}x rated) — {comments}"
            )
    else:
        lines.append("- None")

    lines.append("")
    lines.append("## Tag Frequency (by cook count)")
    if data["tag_frequency"]:
        for tag, count in data["tag_frequency"].items():
            lines.append(f"- {tag}: {count}")
    else:
        lines.append("- No data")

    lines.append("")
    lines.append("## Most Cooked Recipes")
    if data["most_cooked"]:
        for name, count in data["most_cooked"].items():
            lines.append(f"- {name}: {count}x")
    else:
        lines.append("- No data")

    lines.append("")
    lines.append("## Unrated Recipes")
    if data["unrated_recipes"]:
        for name in data["unrated_recipes"]:
            lines.append(f"- {name}")
    else:
        lines.append("- All recipes have been rated")

    return "\n".join(lines)


@mcp.resource("recipes://all")
async def all_recipes_resource() -> str:
    """Compact list of all active recipes as readable text."""
    recipes = await _fetch_all_recipes()
    if not recipes:
        return "No active recipes found."

    lines = ["# All Active Recipes", ""]
    for r in recipes:
        rating_str = (
            f"★ {r['avg_rating']} ({r['rating_count']}x)"
            if r["avg_rating"]
            else "unrated"
        )
        tags_str = ", ".join(r["tags"]) if r["tags"] else "—"
        time_str = ""
        if r["prep_time_minutes"] or r["cook_time_minutes"]:
            total = (r["prep_time_minutes"] or 0) + (r["cook_time_minutes"] or 0)
            time_str = f" | {total} min"
        lines.append(
            f"- [{r['id']}] {r['name']} | {r['difficulty'] or '?'}{time_str}"
            f" | {rating_str} | tags: {tags_str}"
        )
    return "\n".join(lines)
