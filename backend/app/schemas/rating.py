import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class RatingCreate(BaseModel):
    recipe_id: uuid.UUID
    meal_plan_entry_id: uuid.UUID | None = None
    score: int = Field(ge=1, le=5)
    comment: str | None = None
    cooked_on: date | None = None


class RatingUpdate(BaseModel):
    score: int | None = Field(None, ge=1, le=5)
    comment: str | None = None
    cooked_on: date | None = None


class RatingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    recipe_id: uuid.UUID
    meal_plan_entry_id: uuid.UUID | None
    score: int
    comment: str | None
    cooked_on: date | None
    created_at: datetime


class RatingSummaryItem(BaseModel):
    recipe_id: uuid.UUID
    recipe_name: str
    avg_score: float
    rating_count: int
    image_path: str | None = None
