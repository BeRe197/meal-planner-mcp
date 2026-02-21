import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class IngredientCreate(BaseModel):
    name: str
    unit: str | None = None


class IngredientResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    unit: str | None
    created_at: datetime
