# Import all models here so Alembic and SQLAlchemy can discover them.
from app.models.ingredient import Ingredient
from app.models.meal_plan import MealPlan
from app.models.meal_plan_entry import DayOfWeekEnum, MealPlanEntry, MealTypeEnum
from app.models.rating import Rating
from app.models.recipe import DifficultyEnum, Recipe
from app.models.recipe_ingredient import RecipeIngredient

__all__ = [
    "DayOfWeekEnum",
    "DifficultyEnum",
    "Ingredient",
    "MealPlan",
    "MealPlanEntry",
    "MealTypeEnum",
    "Rating",
    "Recipe",
    "RecipeIngredient",
]
