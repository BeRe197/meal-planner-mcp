import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.recipes import (
    _build_recipe_response,
    _get_ingredients_for_recipes,
    _get_ratings_for_recipes,
)
from app.database import get_db
from app.models.meal_plan import MealPlan
from app.models.meal_plan_entry import EntryStatusEnum, MealPlanEntry
from app.models.recipe import Recipe
from app.schemas.meal_plan import (
    EntryStatusUpdate,
    MealPlanCreate,
    MealPlanEntryCreate,
    MealPlanEntryResponse,
    MealPlanEntrySimple,
    MealPlanListResponse,
    MealPlanResponse,
    MealPlanUpdate,
    ReorderRequest,
)
from app.schemas.shopping_list import ShoppingListItem, ShoppingListResponse

router = APIRouter()


async def _load_entries_simple(
    db: AsyncSession, meal_plan_id: uuid.UUID
) -> list[MealPlanEntrySimple]:
    result = await db.execute(
        select(MealPlanEntry, Recipe.name.label("recipe_name"))
        .join(Recipe, MealPlanEntry.recipe_id == Recipe.id)
        .where(MealPlanEntry.meal_plan_id == meal_plan_id)
        .order_by(MealPlanEntry.queue_order)
    )
    return [
        MealPlanEntrySimple(
            id=entry.id,
            recipe_id=entry.recipe_id,
            recipe_name=recipe_name,
            day_of_week=entry.day_of_week,
            meal_type=entry.meal_type,
            planned_servings=entry.planned_servings,
            queue_order=entry.queue_order,
            status=entry.status,
            cooked_at=entry.cooked_at,
        )
        for entry, recipe_name in result.all()
    ]


async def _load_entries_full(
    db: AsyncSession, meal_plan_id: uuid.UUID
) -> list[MealPlanEntryResponse]:
    result = await db.execute(
        select(MealPlanEntry, Recipe)
        .join(Recipe, MealPlanEntry.recipe_id == Recipe.id)
        .where(MealPlanEntry.meal_plan_id == meal_plan_id)
        .order_by(MealPlanEntry.queue_order)
    )
    rows = result.all()

    # Compute is_next: first planned entry by queue_order
    first_planned_id: uuid.UUID | None = None
    for entry, _ in rows:
        if entry.status == EntryStatusEnum.planned:
            first_planned_id = entry.id
            break

    recipe_ids = [recipe.id for _, recipe in rows]
    ingredients_map = await _get_ingredients_for_recipes(db, recipe_ids)
    ratings_map = await _get_ratings_for_recipes(db, recipe_ids)

    return [
        MealPlanEntryResponse(
            id=entry.id,
            recipe_id=entry.recipe_id,
            day_of_week=entry.day_of_week,
            meal_type=entry.meal_type,
            planned_servings=entry.planned_servings,
            queue_order=entry.queue_order,
            status=entry.status,
            is_next=entry.id == first_planned_id,
            cooked_at=entry.cooked_at,
            recipe=_build_recipe_response(
                recipe, ingredients_map[recipe.id], *ratings_map[recipe.id]
            ),
        )
        for entry, recipe in rows
    ]


def _build_plan_response(
    plan: MealPlan, entries: list[MealPlanEntryResponse]
) -> MealPlanResponse:
    return MealPlanResponse(
        id=plan.id,
        week_start=plan.week_start,
        servings=plan.servings,
        notes=plan.notes,
        generated_by=plan.generated_by,
        created_at=plan.created_at,
        entries=entries,
    )


@router.get("/", response_model=list[MealPlanListResponse])
async def list_meal_plans(
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).order_by(MealPlan.week_start.desc()))
    plans = list(result.scalars().all())

    out = []
    for plan in plans:
        entries = await _load_entries_simple(db, plan.id)
        out.append(
            MealPlanListResponse(
                id=plan.id,
                week_start=plan.week_start,
                servings=plan.servings,
                notes=plan.notes,
                generated_by=plan.generated_by,
                created_at=plan.created_at,
                entries=entries,
            )
        )
    return out


# NOTE: /current must be registered before /{meal_plan_id}
@router.get("/current", response_model=MealPlanResponse)
async def get_current_meal_plan(
    db: AsyncSession = Depends(get_db),
) -> Any:
    today = date.today()
    monday = today - timedelta(days=today.weekday())

    result = await db.execute(
        select(MealPlan).where(MealPlan.week_start == monday)
    )
    plan = result.scalar_one_or_none()

    if plan is None:
        # Fall back to most recent plan
        result = await db.execute(
            select(MealPlan).order_by(MealPlan.week_start.desc()).limit(1)
        )
        plan = result.scalar_one_or_none()

    if plan is None:
        raise HTTPException(status_code=404, detail="No meal plan found")

    entries = await _load_entries_full(db, plan.id)
    return _build_plan_response(plan, entries)


# NOTE: /entries/{entry_id} must be registered before /{meal_plan_id}
@router.patch("/entries/{entry_id}/status", response_model=MealPlanEntryResponse)
async def update_entry_status(
    entry_id: uuid.UUID,
    body: EntryStatusUpdate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(
        select(MealPlanEntry).where(MealPlanEntry.id == entry_id)
    )
    entry = result.scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")

    entry.status = body.status
    if body.status == EntryStatusEnum.cooked:
        entry.cooked_at = body.cooked_at or datetime.now(tz=timezone.utc)
    elif body.status == EntryStatusEnum.planned:
        entry.cooked_at = None

    await db.commit()
    await db.refresh(entry)

    # Load the associated recipe for the response
    recipe_result = await db.execute(
        select(Recipe).where(Recipe.id == entry.recipe_id)
    )
    recipe = recipe_result.scalar_one()
    ingredients_map = await _get_ingredients_for_recipes(db, [recipe.id])
    ratings_map = await _get_ratings_for_recipes(db, [recipe.id])

    # Check is_next in context of the plan
    plan_entries_result = await db.execute(
        select(MealPlanEntry)
        .where(MealPlanEntry.meal_plan_id == entry.meal_plan_id)
        .order_by(MealPlanEntry.queue_order)
    )
    plan_entries = plan_entries_result.scalars().all()
    first_planned_id: uuid.UUID | None = None
    for pe in plan_entries:
        if pe.status == EntryStatusEnum.planned:
            first_planned_id = pe.id
            break

    return MealPlanEntryResponse(
        id=entry.id,
        recipe_id=entry.recipe_id,
        day_of_week=entry.day_of_week,
        meal_type=entry.meal_type,
        planned_servings=entry.planned_servings,
        queue_order=entry.queue_order,
        status=entry.status,
        is_next=entry.id == first_planned_id,
        cooked_at=entry.cooked_at,
        recipe=_build_recipe_response(
            recipe, ingredients_map[recipe.id], *ratings_map[recipe.id]
        ),
    )


@router.get("/{meal_plan_id}", response_model=MealPlanResponse)
async def get_meal_plan(
    meal_plan_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    plan = result.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    entries = await _load_entries_full(db, plan.id)
    return _build_plan_response(plan, entries)


@router.post("/", response_model=MealPlanResponse, status_code=201)
async def create_meal_plan(
    body: MealPlanCreate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    # Check uniqueness of week_start
    existing = await db.execute(
        select(MealPlan).where(MealPlan.week_start == body.week_start)
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=409, detail="A meal plan for this week already exists"
        )

    plan = MealPlan(
        week_start=body.week_start,
        servings=body.servings,
        notes=body.notes,
        generated_by=body.generated_by,
    )
    db.add(plan)
    await db.flush()

    for i, ec in enumerate(body.entries):
        order = ec.queue_order if ec.queue_order is not None else i
        db.add(
            MealPlanEntry(
                meal_plan_id=plan.id,
                recipe_id=ec.recipe_id,
                day_of_week=ec.day_of_week,
                meal_type=ec.meal_type,
                planned_servings=ec.planned_servings,
                queue_order=order,
            )
        )

    await db.commit()
    await db.refresh(plan)

    entries = await _load_entries_full(db, plan.id)
    return _build_plan_response(plan, entries)


@router.put("/{meal_plan_id}", response_model=MealPlanResponse)
async def update_meal_plan(
    meal_plan_id: uuid.UUID,
    body: MealPlanUpdate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    plan = result.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(plan, field, value)

    await db.commit()
    await db.refresh(plan)

    entries = await _load_entries_full(db, plan.id)
    return _build_plan_response(plan, entries)


@router.post("/{meal_plan_id}/entries", response_model=MealPlanEntryResponse, status_code=201)
async def add_entry(
    meal_plan_id: uuid.UUID,
    body: MealPlanEntryCreate,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    # Determine queue_order: use provided or append at end
    if body.queue_order is not None:
        order = body.queue_order
    else:
        count_result = await db.execute(
            select(MealPlanEntry).where(MealPlanEntry.meal_plan_id == meal_plan_id)
        )
        order = len(count_result.scalars().all())

    entry = MealPlanEntry(
        meal_plan_id=meal_plan_id,
        recipe_id=body.recipe_id,
        day_of_week=body.day_of_week,
        meal_type=body.meal_type,
        planned_servings=body.planned_servings,
        queue_order=order,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)

    recipe_result = await db.execute(select(Recipe).where(Recipe.id == entry.recipe_id))
    recipe = recipe_result.scalar_one()
    ingredients_map = await _get_ingredients_for_recipes(db, [recipe.id])
    ratings_map = await _get_ratings_for_recipes(db, [recipe.id])

    # is_next check
    plan_entries_result = await db.execute(
        select(MealPlanEntry)
        .where(MealPlanEntry.meal_plan_id == meal_plan_id)
        .order_by(MealPlanEntry.queue_order)
    )
    plan_entries = plan_entries_result.scalars().all()
    first_planned_id: uuid.UUID | None = None
    for pe in plan_entries:
        if pe.status == EntryStatusEnum.planned:
            first_planned_id = pe.id
            break

    return MealPlanEntryResponse(
        id=entry.id,
        recipe_id=entry.recipe_id,
        day_of_week=entry.day_of_week,
        meal_type=entry.meal_type,
        planned_servings=entry.planned_servings,
        queue_order=entry.queue_order,
        status=entry.status,
        is_next=entry.id == first_planned_id,
        cooked_at=entry.cooked_at,
        recipe=_build_recipe_response(
            recipe, ingredients_map[recipe.id], *ratings_map[recipe.id]
        ),
    )


@router.delete("/{meal_plan_id}/entries/{entry_id}", status_code=204)
async def remove_entry(
    meal_plan_id: uuid.UUID,
    entry_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        select(MealPlanEntry).where(
            MealPlanEntry.id == entry_id,
            MealPlanEntry.meal_plan_id == meal_plan_id,
        )
    )
    entry = result.scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")

    await db.delete(entry)
    await db.commit()


@router.put("/{meal_plan_id}/reorder", response_model=MealPlanResponse)
async def reorder_entries(
    meal_plan_id: uuid.UUID,
    body: ReorderRequest,
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    plan = result.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    # Load all entries for this plan
    entries_result = await db.execute(
        select(MealPlanEntry).where(MealPlanEntry.meal_plan_id == meal_plan_id)
    )
    entries_by_id = {e.id: e for e in entries_result.scalars().all()}

    # Validate all provided IDs belong to this plan
    for eid in body.entry_ids:
        if eid not in entries_by_id:
            raise HTTPException(
                status_code=400, detail=f"Entry {eid} not found in this plan"
            )

    # Update queue_order for the provided entries
    for new_order, eid in enumerate(body.entry_ids):
        entries_by_id[eid].queue_order = new_order

    await db.commit()

    entries = await _load_entries_full(db, plan.id)
    return _build_plan_response(plan, entries)


@router.delete("/{meal_plan_id}", status_code=204)
async def delete_meal_plan(
    meal_plan_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    plan = result.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    await db.delete(plan)
    await db.commit()


@router.get("/{meal_plan_id}/shopping-list", response_model=ShoppingListResponse)
async def get_shopping_list(
    meal_plan_id: uuid.UUID,
    output_format: str | None = Query(None, alias="format"),
    db: AsyncSession = Depends(get_db),
) -> Any:
    result = await db.execute(select(MealPlan).where(MealPlan.id == meal_plan_id))
    plan = result.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found")

    entries = await _load_entries_full(db, meal_plan_id)

    # Aggregate by (ingredient_name_lower, unit)
    aggregated: dict[tuple[str, str | None], dict[str, Any]] = {}
    for entry in entries:
        recipe_name = entry.recipe.name
        for ing in entry.recipe.ingredients:
            key = (ing.ingredient_name.lower(), ing.unit)
            if key not in aggregated:
                aggregated[key] = {
                    "ingredient": ing.ingredient_name,
                    "amount": ing.amount,
                    "unit": ing.unit,
                    "recipes": [recipe_name],
                }
            else:
                agg = aggregated[key]
                if agg["amount"] is not None and ing.amount is not None:
                    agg["amount"] = agg["amount"] + ing.amount
                elif ing.amount is not None:
                    agg["amount"] = ing.amount
                if recipe_name not in agg["recipes"]:
                    agg["recipes"].append(recipe_name)

    items = [ShoppingListItem(**v) for v in aggregated.values()]

    if output_format == "text":
        lines = []
        for item in items:
            amount_str = f"{item.amount:g} " if item.amount is not None else ""
            unit_str = f"{item.unit} " if item.unit else ""
            lines.append(f"□ {amount_str}{unit_str}{item.ingredient}")
        from fastapi.responses import PlainTextResponse

        return PlainTextResponse("\n".join(lines))

    return ShoppingListResponse(items=items)
