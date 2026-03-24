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


async def test_create_meal_plan_without_week_start(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/meal-plans",
        json={"name": "Test Plan", "entries": []},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Test Plan"
    assert data["is_active"] is False
    assert data["week_start"] is None
    assert "id" in data


async def test_create_meal_plan_active(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/meal-plans",
        json={"name": "Active Plan", "is_active": True},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["is_active"] is True


async def test_toggle_meal_plan_active(client: AsyncClient) -> None:
    create_resp = await client.post(
        "/api/v1/meal-plans",
        json={"name": "Toggle Plan"},
    )
    assert create_resp.status_code == 201
    plan_id = create_resp.json()["id"]
    assert create_resp.json()["is_active"] is False

    update_resp = await client.put(
        f"/api/v1/meal-plans/{plan_id}",
        json={"is_active": True},
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["is_active"] is True


async def test_multiple_plans_can_be_active(client: AsyncClient) -> None:
    resp1 = await client.post("/api/v1/meal-plans", json={"name": "Plan A", "is_active": True})
    resp2 = await client.post("/api/v1/meal-plans", json={"name": "Plan B", "is_active": True})
    assert resp1.status_code == 201
    assert resp2.status_code == 201
    assert resp1.json()["is_active"] is True
    assert resp2.json()["is_active"] is True


async def test_get_shopping_list_returns_items(client: AsyncClient) -> None:
    create_resp = await client.post(
        "/api/v1/meal-plans",
        json={"name": "Shopping List Plan", "entries": []},
    )
    assert create_resp.status_code == 201
    plan_id = create_resp.json()["id"]

    resp = await client.get(f"/api/v1/meal-plans/{plan_id}/shopping-list")
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)
