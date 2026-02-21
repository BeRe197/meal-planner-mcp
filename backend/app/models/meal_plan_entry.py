import enum
import uuid

from sqlalchemy import Enum as SAEnum, ForeignKey, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class DayOfWeekEnum(str, enum.Enum):
    montag = "montag"
    dienstag = "dienstag"
    mittwoch = "mittwoch"
    donnerstag = "donnerstag"
    freitag = "freitag"
    samstag = "samstag"
    sonntag = "sonntag"


class MealTypeEnum(str, enum.Enum):
    fruehstueck = "frühstück"
    mittagessen = "mittagessen"
    abendessen = "abendessen"


class MealPlanEntry(Base):
    __tablename__ = "meal_plan_entries"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    meal_plan_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("meal_plans.id", ondelete="CASCADE"),
        nullable=False,
    )
    recipe_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("recipes.id", ondelete="RESTRICT"),
        nullable=False,
    )
    day_of_week: Mapped[DayOfWeekEnum] = mapped_column(
        SAEnum(DayOfWeekEnum, name="day_of_week", create_type=False), nullable=False
    )
    meal_type: Mapped[MealTypeEnum] = mapped_column(
        SAEnum(MealTypeEnum, name="meal_type", create_type=False), nullable=False
    )
    planned_servings: Mapped[int | None] = mapped_column(Integer, nullable=True)
