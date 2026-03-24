import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.models.meal_plan_entry import DayOfWeekEnum, EntryStatusEnum, MealTypeEnum
from app.schemas.recipe import RecipeResponse


class MealPlanEntryCreate(BaseModel):
    recipe_id: uuid.UUID
    day_of_week: DayOfWeekEnum | None = None
    meal_type: MealTypeEnum | None = None
    planned_servings: int | None = None
    queue_order: int | None = None


class MealPlanEntrySimple(BaseModel):
    id: uuid.UUID
    recipe_id: uuid.UUID
    recipe_name: str
    day_of_week: DayOfWeekEnum | None
    meal_type: MealTypeEnum | None
    planned_servings: int | None
    queue_order: int
    status: EntryStatusEnum
    cooked_at: datetime | None


class MealPlanEntryResponse(BaseModel):
    id: uuid.UUID
    recipe_id: uuid.UUID
    day_of_week: DayOfWeekEnum | None
    meal_type: MealTypeEnum | None
    planned_servings: int | None
    queue_order: int
    status: EntryStatusEnum
    is_next: bool = False
    cooked_at: datetime | None
    recipe: RecipeResponse


class ReorderRequest(BaseModel):
    entry_ids: list[uuid.UUID]


class EntryStatusUpdate(BaseModel):
    status: EntryStatusEnum
    cooked_at: datetime | None = None


class MealPlanCreate(BaseModel):
    name: str | None = None
    is_active: bool = False
    servings: int = 2
    notes: str | None = None
    generated_by: str | None = None
    entries: list[MealPlanEntryCreate] = []


class MealPlanUpdate(BaseModel):
    name: str | None = None
    is_active: bool | None = None
    servings: int | None = None
    notes: str | None = None
    generated_by: str | None = None


class MealPlanListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    week_start: date | None
    name: str | None
    is_active: bool
    servings: int
    notes: str | None
    generated_by: str | None
    created_at: datetime
    entries: list[MealPlanEntrySimple] = []


class MealPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    week_start: date | None
    name: str | None
    is_active: bool
    servings: int
    notes: str | None
    generated_by: str | None
    created_at: datetime
    entries: list[MealPlanEntryResponse] = []
