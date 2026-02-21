from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.ingredient import Ingredient
from app.schemas.ingredient import IngredientCreate, IngredientResponse

router = APIRouter()


@router.get("/", response_model=list[IngredientResponse])
async def list_ingredients(
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(Ingredient).order_by(Ingredient.name))
    return list(result.scalars().all())


@router.post("/", response_model=IngredientResponse, status_code=201)
async def create_ingredient(
    body: IngredientCreate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    # Check for case-insensitive duplicate
    existing = await db.execute(
        select(Ingredient).where(func.lower(Ingredient.name) == body.name.lower())
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="Ingredient already exists")

    ingredient = Ingredient(name=body.name, unit=body.unit)
    db.add(ingredient)
    await db.commit()
    await db.refresh(ingredient)
    return ingredient
