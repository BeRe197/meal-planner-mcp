"""
Seed script: imports Woche 1 sample data (7 meals, 2 Personen, Mittagessen).

Run from backend/:
    uv run python -m app.seed
"""

import asyncio
import uuid
from datetime import date, timedelta

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models.ingredient import Ingredient
from app.models.meal_plan import MealPlan
from app.models.meal_plan_entry import DayOfWeekEnum, MealPlanEntry, MealTypeEnum
from app.models.recipe import DifficultyEnum, Recipe
from app.models.recipe_ingredient import RecipeIngredient

# ---------------------------------------------------------------------------
# Recipe definitions
# ---------------------------------------------------------------------------

RECIPES: list[dict] = [
    {
        "name": "Pasta Aglio e Olio mit Rucola",
        "description": "Klassische italienische Pasta mit Knoblauch, Olivenöl und frischem Rucola.",
        "servings": 2,
        "prep_time_minutes": 10,
        "cook_time_minutes": 10,
        "difficulty": DifficultyEnum.einfach,
        "tags": ["vegetarisch", "pasta", "schnell"],
        "source": "manual",
        "instructions": [
            "Spaghetti in reichlich Salzwasser nach Packungsanweisung al dente kochen.",
            "Knoblauch schälen und in dünne Scheiben schneiden. Chilischote in feine Ringe schneiden.",
            "Olivenöl in einer großen Pfanne auf mittlerer Hitze erwärmen. Knoblauch und Chili darin goldgelb anschwitzen (ca. 3 Minuten).",
            "Pasta abgießen und dabei eine Tasse Kochwasser auffangen.",
            "Spaghetti zur Pfanne geben, etwas Kochwasser hinzufügen und alles gut vermengen.",
            "Mit Salz und Pfeffer abschmecken, Rucola unterheben.",
            "Mit frisch geriebenem Parmesan servieren.",
        ],
        "ingredients": [
            ("Spaghetti", 250.0, "g", None),
            ("Knoblauchzehe", 4.0, "Stück", None),
            ("Chilischote", 1.0, "Stück", None),
            ("Olivenöl", 100.0, "ml", None),
            ("Rucola", 1.0, "Handvoll", None),
            ("Parmesan", 50.0, "g", "frisch gerieben"),
            ("Salz", None, None, "nach Geschmack"),
            ("Pfeffer", None, None, "nach Geschmack"),
        ],
    },
    {
        "name": "Hähnchen-Curry mit Reis",
        "description": "Cremiges Hähnchen-Curry mit Kokosmilch und duftendem Basmatireis.",
        "servings": 2,
        "prep_time_minutes": 10,
        "cook_time_minutes": 25,
        "difficulty": DifficultyEnum.mittel,
        "tags": ["fleisch", "asiatisch", "reis"],
        "source": "manual",
        "instructions": [
            "Basmatireis waschen und nach Packungsanweisung kochen.",
            "Hähnchenbrustfilet in mundgerechte Stücke schneiden. Zwiebel würfeln, Paprika in Streifen schneiden.",
            "Öl in einer Pfanne erhitzen. Zwiebel glasig dünsten, dann Hähnchen scharf anbraten.",
            "Currypaste hinzufügen und 1 Minute mitrösten.",
            "Paprika dazugeben und 2 Minuten mitbraten.",
            "Kokosmilch und Gemüsebrühe angießen, bei mittlerer Hitze 15 Minuten köcheln lassen.",
            "Mit Salz abschmecken und mit Reis servieren.",
        ],
        "ingredients": [
            ("Hähnchenbrustfilet", 300.0, "g", None),
            ("Basmatireis", 200.0, "g", None),
            ("Zwiebel", 1.0, "Stück", None),
            ("Paprika", 1.0, "Stück", None),
            ("Kokosmilch", 200.0, "ml", None),
            ("Currypaste", 2.0, "EL", None),
            ("Gemüsebrühe", 500.0, "ml", None),
            ("Öl", 2.0, "EL", None),
        ],
    },
    {
        "name": "Gefüllte Paprika vegetarisch",
        "description": "Bunte Paprika mit herzhafter Quinoa-Kichererbsen-Füllung und Feta überbacken.",
        "servings": 2,
        "prep_time_minutes": 30,
        "cook_time_minutes": 25,
        "difficulty": DifficultyEnum.mittel,
        "tags": ["vegetarisch", "ofen", "mediterran"],
        "source": "manual",
        "instructions": [
            "Quinoa nach Packungsanweisung kochen. Backofen auf 200 °C Ober-/Unterhitze vorheizen.",
            "Paprika halbieren, Kerne und weiße Häute entfernen und mit der Schnittfläche nach oben in eine Auflaufform legen.",
            "Zwiebel fein würfeln und in etwas Öl glasig dünsten. Zucchini würfeln und 2 Minuten mitbraten.",
            "Kichererbsen abtropfen lassen und abspülen. Mit Quinoa, Zwiebel-Zucchini-Mischung, Kreuzkümmel und Paprikapulver vermengen.",
            "Feta zerbröckeln und unterheben. Mischung mit Salz und Pfeffer abschmecken.",
            "Paprikahälften großzügig mit der Füllung befüllen.",
            "Mit Alufolie abdecken und 20 Minuten backen. Folie entfernen und weitere 5 Minuten überbacken, bis die Paprika weich und leicht gebräunt sind.",
        ],
        "ingredients": [
            ("Paprika", 4.0, "Stück", None),
            ("Quinoa", 150.0, "g", None),
            ("Kichererbsen", 1.0, "Dose", "abgetropft (ca. 240 g)"),
            ("Zucchini", 1.0, "Stück", None),
            ("Zwiebel", 1.0, "Stück", None),
            ("Feta", 200.0, "g", None),
            ("Kreuzkümmel", 1.0, "TL", "gemahlen"),
            ("Paprikapulver", 1.0, "TL", "edelsüß"),
            ("Salz", None, None, "nach Geschmack"),
            ("Pfeffer", None, None, "nach Geschmack"),
            ("Öl", 1.0, "EL", None),
        ],
    },
    {
        "name": "Asiatische Nudelpfanne mit Gemüse",
        "description": "Schnelle Wok-Nudeln mit buntem Gemüse, Ei und Sojasoße.",
        "servings": 2,
        "prep_time_minutes": 10,
        "cook_time_minutes": 10,
        "difficulty": DifficultyEnum.einfach,
        "tags": ["vegetarisch", "asiatisch", "schnell", "nudeln"],
        "source": "manual",
        "instructions": [
            "Mie-Nudeln nach Packungsanweisung kochen und gut abtropfen lassen.",
            "Gemüse waschen und in mundgerechte Stücke schneiden.",
            "Ingwer und Knoblauch fein reiben oder hacken.",
            "Sesamöl in einem Wok oder einer großen Pfanne bei hoher Hitze erhitzen. Knoblauch und Ingwer kurz (30 Sekunden) anbraten.",
            "Gemüse hinzufügen und bei hoher Hitze unter ständigem Rühren 3–4 Minuten braten.",
            "Nudeln dazugeben, Eier aufschlagen und zügig unterheben, bis das Ei gestockt ist.",
            "Sojasoße einrühren, mit Sesam bestreuen und sofort servieren.",
        ],
        "ingredients": [
            ("Mie-Nudeln", 200.0, "g", None),
            ("Gemüsemix", 300.0, "g", "z. B. Brokkoli, Karotten, Paprika, Zuckerschoten"),
            ("Ei", 2.0, "Stück", None),
            ("Sojasoße", 3.0, "EL", None),
            ("Sesamöl", 1.0, "EL", None),
            ("Ingwer", 2.0, "cm", "frisch, gerieben"),
            ("Knoblauchzehe", 2.0, "Stück", None),
            ("Sesam", 1.0, "EL", "geröstet"),
        ],
    },
    {
        "name": "Lachsfilet mit Ofengemüse",
        "description": "Saftiges Lachsfilet auf buntem Ofengemüse mit Zitrone und Kräutern.",
        "servings": 2,
        "prep_time_minutes": 15,
        "cook_time_minutes": 20,
        "difficulty": DifficultyEnum.einfach,
        "tags": ["fisch", "ofen", "gesund"],
        "source": "manual",
        "instructions": [
            "Backofen auf 200 °C Ober-/Unterhitze vorheizen. Kartoffeln schälen und in ca. 2 cm große Würfel schneiden.",
            "Zucchini und Paprika in grobe Stücke schneiden. Kartoffeln, Zucchini, Paprika und Cherrytomaten auf ein mit Backpapier ausgelegtes Blech geben.",
            "Gemüse mit Olivenöl beträufeln, salzen, pfeffern und mit Kräutern bestreuen. 15 Minuten vorbacken.",
            "Lachsfilets mit Zitronensaft beträufeln, mit Salz und Pfeffer würzen.",
            "Lachs auf das vorgegarte Gemüse legen und weitere 15–20 Minuten backen, bis der Fisch in der Mitte gar ist.",
            "Mit Zitronenspalten servieren.",
        ],
        "ingredients": [
            ("Lachsfilet", 2.0, "Stück", "à ca. 150 g"),
            ("Kartoffeln", 400.0, "g", None),
            ("Zucchini", 1.0, "Stück", None),
            ("Paprika", 1.0, "Stück", None),
            ("Cherrytomaten", 200.0, "g", None),
            ("Olivenöl", 3.0, "EL", None),
            ("Zitrone", 1.0, "Stück", None),
            ("Kräuter", 1.0, "Handvoll", "z. B. Thymian, Rosmarin"),
            ("Salz", None, None, "nach Geschmack"),
            ("Pfeffer", None, None, "nach Geschmack"),
        ],
    },
    {
        "name": "Shakshuka mit Fladenbrot",
        "description": "In würziger Tomatensauce pochierte Eier mit Feta und frischem Koriander.",
        "servings": 2,
        "prep_time_minutes": 10,
        "cook_time_minutes": 25,
        "difficulty": DifficultyEnum.mittel,
        "tags": ["vegetarisch", "mediterran", "eier"],
        "source": "manual",
        "instructions": [
            "Zwiebel und Knoblauch fein würfeln. Paprika in feine Streifen schneiden.",
            "Öl in einer großen, tiefen Pfanne erhitzen. Zwiebel 3 Minuten glasig dünsten, dann Knoblauch und Paprika dazugeben und weitere 3 Minuten braten.",
            "Kreuzkümmel, Paprikapulver und Cayennepfeffer hinzufügen und 1 Minute unter Rühren rösten.",
            "Gehackte Tomaten angießen, mit Salz abschmecken und 10 Minuten bei mittlerer Hitze köcheln lassen.",
            "Mit einem Löffel vier Mulden in die Sauce drücken und je ein Ei hineingleiten lassen.",
            "Deckel auflegen und die Eier bei mittlerer Hitze 5–8 Minuten stocken lassen (Eigelb sollte noch leicht flüssig sein).",
            "Mit zerbröckeltem Feta und frischem Koriander bestreuen. Mit Fladenbrot servieren.",
        ],
        "ingredients": [
            ("Ei", 4.0, "Stück", None),
            ("Gehackte Tomaten", 400.0, "g", "1 Dose"),
            ("Paprika", 2.0, "Stück", None),
            ("Zwiebel", 1.0, "Stück", None),
            ("Knoblauchzehe", 2.0, "Stück", None),
            ("Kreuzkümmel", 1.0, "TL", "gemahlen"),
            ("Paprikapulver", 1.0, "TL", "edelsüß"),
            ("Cayennepfeffer", 0.5, "TL", None),
            ("Feta", 100.0, "g", "zerbröckelt"),
            ("Koriander", 1.0, "Handvoll", "frisch"),
            ("Fladenbrot", 2.0, "Stück", None),
            ("Öl", 2.0, "EL", None),
            ("Salz", None, None, "nach Geschmack"),
        ],
    },
    {
        "name": "Risotto mit Pilzen und Parmesan",
        "description": "Cremiges Risotto mit gemischten Pilzen und frisch geriebenem Parmesan.",
        "servings": 2,
        "prep_time_minutes": 10,
        "cook_time_minutes": 30,
        "difficulty": DifficultyEnum.mittel,
        "tags": ["vegetarisch", "italienisch", "reis"],
        "source": "manual",
        "instructions": [
            "Gemüsebrühe in einem kleinen Topf aufkochen und warm halten. Zwiebel und Knoblauch fein würfeln.",
            "Pilze putzen (nicht waschen) und in Scheiben schneiden.",
            "Butter in einem großen, weiten Topf bei mittlerer Hitze zerlassen. Zwiebel und Knoblauch 3 Minuten glasig dünsten.",
            "Pilze dazugeben und 3–4 Minuten braten, bis sie leicht gebräunt sind. Risottoreis hinzufügen und 1–2 Minuten glasig dünsten.",
            "Mit Weißwein ablöschen und unter Rühren köcheln lassen, bis er fast vollständig aufgesogen ist.",
            "Schöpfkellenweise heiße Brühe hinzufügen und ständig rühren, bis die Flüssigkeit aufgesogen ist. Vorgang wiederholen, bis der Reis al dente ist (ca. 20–25 Minuten).",
            "Parmesan einrühren, mit Salz und Pfeffer abschmecken und mit frischer Petersilie garnieren.",
        ],
        "ingredients": [
            ("Risottoreis", 200.0, "g", None),
            ("Pilze", 300.0, "g", "gemischt, z. B. Champignons, Shiitake"),
            ("Zwiebel", 1.0, "Stück", None),
            ("Knoblauchzehe", 2.0, "Stück", None),
            ("Weißwein", 100.0, "ml", "trocken"),
            ("Gemüsebrühe", 800.0, "ml", "heiß"),
            ("Parmesan", 80.0, "g", "frisch gerieben"),
            ("Butter", 30.0, "g", None),
            ("Petersilie", 1.0, "Handvoll", "frisch, gehackt"),
            ("Salz", None, None, "nach Geschmack"),
            ("Pfeffer", None, None, "nach Geschmack"),
        ],
    },
]

# Map recipe index → DayOfWeekEnum (Monday–Sunday)
DAY_MAP: list[DayOfWeekEnum] = [
    DayOfWeekEnum.montag,
    DayOfWeekEnum.dienstag,
    DayOfWeekEnum.mittwoch,
    DayOfWeekEnum.donnerstag,
    DayOfWeekEnum.freitag,
    DayOfWeekEnum.samstag,
    DayOfWeekEnum.sonntag,
]

# Current week's Monday (dynamic)
_today = date.today()
WEEK_START = _today - timedelta(days=_today.weekday())


async def _get_or_create_ingredient(
    session, name: str, unit: str | None
) -> Ingredient:
    """Return existing ingredient (by lowercase name) or create a new one."""
    result = await session.execute(
        select(Ingredient).where(
            Ingredient.name.ilike(name)  # uses the lower() index
        )
    )
    existing = result.scalars().first()
    if existing:
        return existing
    ingredient = Ingredient(id=uuid.uuid4(), name=name, unit=unit)
    session.add(ingredient)
    await session.flush()  # get the id without committing
    return ingredient


async def seed() -> None:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            # Skip if recipes already exist
            result = await session.execute(select(Recipe).limit(1))
            if result.scalars().first() is not None:
                print("Seed data already present — skipping.")
                return

            recipe_objects: list[Recipe] = []

            for recipe_data in RECIPES:
                recipe = Recipe(
                    id=uuid.uuid4(),
                    name=recipe_data["name"],
                    description=recipe_data["description"],
                    servings=recipe_data["servings"],
                    prep_time_minutes=recipe_data["prep_time_minutes"],
                    cook_time_minutes=recipe_data["cook_time_minutes"],
                    difficulty=recipe_data["difficulty"],
                    instructions=recipe_data["instructions"],
                    tags=recipe_data["tags"],
                    source=recipe_data["source"],
                    is_active=True,
                )
                session.add(recipe)
                await session.flush()

                for ing_name, amount, unit, notes in recipe_data["ingredients"]:
                    ingredient = await _get_or_create_ingredient(
                        session, ing_name, unit
                    )
                    ri = RecipeIngredient(
                        id=uuid.uuid4(),
                        recipe_id=recipe.id,
                        ingredient_id=ingredient.id,
                        amount=amount,
                        unit=unit,
                        notes=notes,
                    )
                    session.add(ri)

                recipe_objects.append(recipe)

            # Create meal plan for Woche 1
            meal_plan = MealPlan(
                id=uuid.uuid4(),
                week_start=WEEK_START,
                servings=2,
                notes="Woche 1 — Beispiel-Speiseplan",
                generated_by="manual",
            )
            session.add(meal_plan)
            await session.flush()

            # Assign each recipe to one day (Mon–Sun), Mittagessen
            for i, recipe in enumerate(recipe_objects):
                entry = MealPlanEntry(
                    id=uuid.uuid4(),
                    meal_plan_id=meal_plan.id,
                    recipe_id=recipe.id,
                    day_of_week=DAY_MAP[i],
                    meal_type=MealTypeEnum.mittagessen,
                    planned_servings=2,
                )
                session.add(entry)

        print(f"Seeded {len(RECIPES)} recipes and meal plan for week {WEEK_START}.")


if __name__ == "__main__":
    asyncio.run(seed())
