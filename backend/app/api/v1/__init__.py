from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1 import ingredients, meal_plans, ratings, recipes
from app.database import get_db

router = APIRouter()

router.include_router(recipes.router, prefix="/recipes", tags=["recipes"])
router.include_router(ingredients.router, prefix="/ingredients", tags=["ingredients"])
router.include_router(meal_plans.router, prefix="/meal-plans", tags=["meal-plans"])
router.include_router(ratings.router, prefix="/ratings", tags=["ratings"])


@router.get("/health", tags=["health"])
async def health_check(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok", "db": "connected"}
