import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, Integer, String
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


class EntryStatusEnum(str, enum.Enum):
    planned = "planned"
    cooked = "cooked"
    skipped = "skipped"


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
    day_of_week: Mapped[DayOfWeekEnum | None] = mapped_column(
        SAEnum(DayOfWeekEnum, name="day_of_week", create_type=False), nullable=True
    )
    meal_type: Mapped[MealTypeEnum | None] = mapped_column(
        SAEnum(MealTypeEnum, name="meal_type", create_type=False), nullable=True
    )
    planned_servings: Mapped[int | None] = mapped_column(Integer, nullable=True)
    queue_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[EntryStatusEnum] = mapped_column(
        String(20), nullable=False, default=EntryStatusEnum.planned
    )
    cooked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
