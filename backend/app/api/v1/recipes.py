import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.ingredient import Ingredient
from app.models.rating import Rating
from app.models.recipe import DifficultyEnum, Recipe
from app.models.recipe_ingredient import RecipeIngredient
from app.schemas.recipe import (
    RecipeCreate,
    RecipeIngredientResponse,
    RecipeResponse,
    RecipeUpdate,
)

router = APIRouter()


async def _get_ingredients_for_recipes(
    db: AsyncSession, recipe_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[RecipeIngredientResponse]]:
    if not recipe_ids:
        return {}
    result = await db.execute(
        select(
            RecipeIngredient,
            Ingredient.name.label("ingredient_name"),
        )
        .join(Ingredient, RecipeIngredient.ingredient_id == Ingredient.id)
        .where(RecipeIngredient.recipe_id.in_(recipe_ids))
    )
    rows = result.all()
    out: dict[uuid.UUID, list[RecipeIngredientResponse]] = {
        rid: [] for rid in recipe_ids
    }
    for ri, ing_name in rows:
        out[ri.recipe_id].append(
            RecipeIngredientResponse(
                id=ri.id,
                ingredient_id=ri.ingredient_id,
                ingredient_name=ing_name,
                amount=ri.amount,
                unit=ri.unit,
                notes=ri.notes,
            )
        )
    return out


async def _get_ratings_for_recipes(
    db: AsyncSession, recipe_ids: list[uuid.UUID]
) -> dict[uuid.UUID, tuple[float | None, int]]:
    if not recipe_ids:
        return {}
    result = await db.execute(
        select(
            Rating.recipe_id,
            func.avg(Rating.score).label("avg_rating"),
            func.count(Rating.id).label("rating_count"),
        )
        .where(Rating.recipe_id.in_(recipe_ids))
        .group_by(Rating.recipe_id)
    )
    rows = result.all()
    out: dict[uuid.UUID, tuple[float | None, int]] = {
        rid: (None, 0) for rid in recipe_ids
    }
    for recipe_id, avg_rating, rating_count in rows:
        avg = float(avg_rating) if avg_rating is not None else None
        out[recipe_id] = (avg, int(rating_count))
    return out


def _build_recipe_response(
    recipe: Recipe,
    ingredients: list[RecipeIngredientResponse],
    avg_rating: float | None,
    rating_count: int,
) -> RecipeResponse:
    return RecipeResponse(
        id=recipe.id,
        name=recipe.name,
        description=recipe.description,
        servings=recipe.servings,
        prep_time_minutes=recipe.prep_time_minutes,
        cook_time_minutes=recipe.cook_time_minutes,
        difficulty=recipe.difficulty,
        instructions=recipe.instructions,
        tags=recipe.tags,
        source=recipe.source,
        created_at=recipe.created_at,
        updated_at=recipe.updated_at,
        is_active=recipe.is_active,
        ingredients=ingredients,
        avg_rating=avg_rating,
        rating_count=rating_count,
    )


@router.get("/", response_model=list[RecipeResponse])
async def list_recipes(
    tags: list[str] | None = Query(None),
    search: str | None = Query(None),
    difficulty: DifficultyEnum | None = Query(None),
    max_prep_minutes: int | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> Any:
    stmt = select(Recipe).where(Recipe.is_active.is_(True))

    if tags:
        for tag in tags:
            stmt = stmt.where(Recipe.tags.contains([tag]))
    if search:
        stmt = stmt.where(Recipe.name.ilike(f"%{search}%"))
    if difficulty:
        stmt = stmt.where(Recipe.difficulty == difficulty)
    if max_prep_minutes is not None:
        stmt = stmt.where(Recipe.prep_time_minutes <= max_prep_minutes)

    result = await db.execute(stmt)
    recipes = list(result.scalars().all())

    recipe_ids = [r.id for r in recipes]
    ingredients_map = await _get_ingredients_for_recipes(db, recipe_ids)
    ratings_map = await _get_ratings_for_recipes(db, recipe_ids)

    return [
        _build_recipe_response(r, ingredients_map[r.id], *ratings_map[r.id])
        for r in recipes
    ]


@router.get("/{recipe_id}", response_model=RecipeResponse)
async def get_recipe(
    recipe_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(
        select(Recipe).where(Recipe.id == recipe_id, Recipe.is_active.is_(True))
    )
    recipe = result.scalar_one_or_none()
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    ingredients_map = await _get_ingredients_for_recipes(db, [recipe_id])
    ratings_map = await _get_ratings_for_recipes(db, [recipe_id])

    return _build_recipe_response(
        recipe, ingredients_map[recipe_id], *ratings_map[recipe_id]
    )


@router.post("/", response_model=RecipeResponse, status_code=201)
async def create_recipe(
    body: RecipeCreate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    recipe = Recipe(
        name=body.name,
        description=body.description,
        servings=body.servings,
        prep_time_minutes=body.prep_time_minutes,
        cook_time_minutes=body.cook_time_minutes,
        difficulty=body.difficulty,
        instructions=body.instructions,
        tags=body.tags,
        source=body.source,
    )
    db.add(recipe)
    await db.flush()

    for ing in body.ingredients:
        db.add(
            RecipeIngredient(
                recipe_id=recipe.id,
                ingredient_id=ing.ingredient_id,
                amount=ing.amount,
                unit=ing.unit,
                notes=ing.notes,
            )
        )

    await db.commit()
    await db.refresh(recipe)

    ingredients_map = await _get_ingredients_for_recipes(db, [recipe.id])
    return _build_recipe_response(recipe, ingredients_map[recipe.id], None, 0)


@router.put("/{recipe_id}", response_model=RecipeResponse)
async def update_recipe(
    recipe_id: uuid.UUID,
    body: RecipeUpdate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(
        select(Recipe).where(Recipe.id == recipe_id, Recipe.is_active.is_(True))
    )
    recipe = result.scalar_one_or_none()
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    data = body.model_dump(exclude_unset=True)
    new_ingredients = data.pop("ingredients", None)

    for field, value in data.items():
        setattr(recipe, field, value)

    if new_ingredients is not None:
        # Delete existing ingredient entries and replace
        existing = await db.execute(
            select(RecipeIngredient).where(RecipeIngredient.recipe_id == recipe_id)
        )
        for ri in existing.scalars().all():
            await db.delete(ri)
        await db.flush()
        for ing in new_ingredients:
            db.add(
                RecipeIngredient(
                    recipe_id=recipe_id,
                    ingredient_id=ing["ingredient_id"],
                    amount=ing.get("amount"),
                    unit=ing.get("unit"),
                    notes=ing.get("notes"),
                )
            )

    await db.commit()
    await db.refresh(recipe)

    ingredients_map = await _get_ingredients_for_recipes(db, [recipe_id])
    ratings_map = await _get_ratings_for_recipes(db, [recipe_id])
    return _build_recipe_response(
        recipe, ingredients_map[recipe_id], *ratings_map[recipe_id]
    )


@router.delete("/{recipe_id}", status_code=204)
async def delete_recipe(
    recipe_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        select(Recipe).where(Recipe.id == recipe_id, Recipe.is_active.is_(True))
    )
    recipe = result.scalar_one_or_none()
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    recipe.is_active = False
    await db.commit()
