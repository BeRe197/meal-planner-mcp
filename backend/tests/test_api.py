from datetime import date

from httpx import AsyncClient


async def test_health_check(client: AsyncClient) -> None:
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


async def test_get_recipes_returns_list(client: AsyncClient) -> None:
    resp = await client.get("/api/v1/recipes")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


async def test_post_recipe_creates_recipe(client: AsyncClient) -> None:
    resp = await client.post("/api/v1/recipes", json={"name": "Test Recipe"})
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Test Recipe"
    assert "id" in data


async def test_get_meal_plans_current(client: AsyncClient) -> None:
    resp = await client.get("/api/v1/meal-plans/current")
    assert resp.status_code in (200, 404)


async def test_post_rating_creates_rating(client: AsyncClient) -> None:
    recipe_resp = await client.post("/api/v1/recipes", json={"name": "Recipe for Rating"})
    assert recipe_resp.status_code == 201
    recipe_id = recipe_resp.json()["id"]

    resp = await client.post("/api/v1/ratings", json={"recipe_id": recipe_id, "score": 4})
    assert resp.status_code == 201
    data = resp.json()
    assert data["score"] == 4
    assert data["recipe_id"] == recipe_id


async def test_get_shopping_list_returns_items(client: AsyncClient) -> None:
    week_start = date(2099, 1, 6)  # far-future Monday to avoid conflicts
    create_resp = await client.post(
        "/api/v1/meal-plans",
        json={"week_start": week_start.isoformat(), "entries": []},
    )
    if create_resp.status_code == 201:
        plan_id = create_resp.json()["id"]
    else:
        # Plan already exists — grab any plan from the list
        list_resp = await client.get("/api/v1/meal-plans")
        assert list_resp.status_code == 200
        plans = list_resp.json()
        assert plans, "No meal plans in database for shopping-list test"
        plan_id = plans[0]["id"]

    resp = await client.get(f"/api/v1/meal-plans/{plan_id}/shopping-list")
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)
