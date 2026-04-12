import uuid
from datetime import datetime, time, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.meal_plan import MealPlan
from app.models.meal_plan_entry import EntryStatusEnum, MealPlanEntry
from app.models.rating import Rating
from app.models.recipe import Recipe
from app.schemas.rating import RatingCreate, RatingResponse, RatingSummaryItem, RatingUpdate

router = APIRouter()


@router.post("/", response_model=RatingResponse, status_code=201)
async def create_rating(
    body: RatingCreate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    # Verify recipe exists and is active
    result = await db.execute(
        select(Recipe).where(Recipe.id == body.recipe_id, Recipe.is_active.is_(True))
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    rating = Rating(
        recipe_id=body.recipe_id,
        meal_plan_entry_id=body.meal_plan_entry_id,
        score=body.score,
        comment=body.comment,
        cooked_on=body.cooked_on,
    )
    db.add(rating)

    if body.cooked_on is not None and body.meal_plan_entry_id is None:
        entry_result = await db.execute(
            select(MealPlanEntry)
            .join(MealPlan, MealPlanEntry.meal_plan_id == MealPlan.id)
            .where(
                MealPlanEntry.recipe_id == body.recipe_id,
                MealPlanEntry.status == EntryStatusEnum.planned,
                MealPlan.is_active.is_(True),
            )
            .order_by(MealPlanEntry.queue_order.asc())
            .limit(1)
        )
        entry = entry_result.scalar_one_or_none()
        if entry is not None:
            entry.status = EntryStatusEnum.cooked
            entry.cooked_at = datetime.combine(body.cooked_on, time.min, tzinfo=timezone.utc)
            rating.meal_plan_entry_id = entry.id

    await db.commit()
    await db.refresh(rating)
    return rating


@router.put("/{rating_id}", response_model=RatingResponse)
async def update_rating(
    rating_id: uuid.UUID,
    body: RatingUpdate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(Rating).where(Rating.id == rating_id))
    rating = result.scalar_one_or_none()
    if rating is None:
        raise HTTPException(status_code=404, detail="Rating not found")

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(rating, field, value)

    await db.commit()
    await db.refresh(rating)
    return rating


@router.delete("/{rating_id}", status_code=204)
async def delete_rating(
    rating_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(Rating).where(Rating.id == rating_id))
    rating = result.scalar_one_or_none()
    if rating is None:
        raise HTTPException(status_code=404, detail="Rating not found")

    await db.delete(rating)
    await db.commit()


@router.get("/recipe/{recipe_id}", response_model=list[RatingResponse])
async def get_ratings_for_recipe(
    recipe_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(
        select(Rating)
        .where(Rating.recipe_id == recipe_id)
        .order_by(Rating.created_at.desc())
    )
    return list(result.scalars().all())


@router.get("/summary", response_model=list[RatingSummaryItem])
async def get_ratings_summary(
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(
        select(
            Rating.recipe_id,
            Recipe.name.label("recipe_name"),
            func.avg(Rating.score).label("avg_score"),
            func.count(Rating.id).label("rating_count"),
            Recipe.image_path.label("image_path"),
        )
        .join(Recipe, Rating.recipe_id == Recipe.id)
        .where(Recipe.is_active.is_(True))
        .group_by(Rating.recipe_id, Recipe.name, Recipe.image_path)
        .order_by(func.avg(Rating.score).desc())
    )
    return [
        RatingSummaryItem(
            recipe_id=recipe_id,
            recipe_name=recipe_name,
            avg_score=float(avg_score),
            rating_count=int(rating_count),
            image_path=image_path,
        )
        for recipe_id, recipe_name, avg_score, rating_count, image_path
        in result.all()
    ]
