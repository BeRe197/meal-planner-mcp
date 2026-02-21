from fastapi import APIRouter

router = APIRouter()

# Register sub-routers as features are implemented:
# from app.api.v1 import meals, recipes
# router.include_router(meals.router, prefix="/meals", tags=["meals"])
