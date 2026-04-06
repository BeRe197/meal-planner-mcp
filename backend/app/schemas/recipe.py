import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.models.recipe import DifficultyEnum


class RecipeIngredientCreate(BaseModel):
    ingredient_id: uuid.UUID
    amount: float | None = None
    unit: str | None = None
    notes: str | None = None


class RecipeIngredientResponse(BaseModel):
    id: uuid.UUID
    ingredient_id: uuid.UUID
    ingredient_name: str
    amount: float | None
    unit: str | None
    notes: str | None


class RecipeCreate(BaseModel):
    name: str
    description: str | None = None
    servings: int = 2
    prep_time_minutes: int | None = None
    cook_time_minutes: int | None = None
    difficulty: DifficultyEnum = DifficultyEnum.mittel
    instructions: list[Any] = []
    tags: list[str] = []
    source: str | None = None
    ingredients: list[RecipeIngredientCreate] = []


class RecipeUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    servings: int | None = None
    prep_time_minutes: int | None = None
    cook_time_minutes: int | None = None
    difficulty: DifficultyEnum | None = None
    instructions: list[Any] | None = None
    tags: list[str] | None = None
    source: str | None = None
    ingredients: list[RecipeIngredientCreate] | None = None


class RecipeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None
    servings: int
    prep_time_minutes: int | None
    cook_time_minutes: int | None
    difficulty: DifficultyEnum
    instructions: list[Any]
    tags: list[str]
    source: str | None
    image_path: str | None = None
    created_at: datetime
    updated_at: datetime
    is_active: bool
    ingredients: list[RecipeIngredientResponse] = []
    avg_rating: float | None = None
    rating_count: int = 0
