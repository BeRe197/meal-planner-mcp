from pydantic import BaseModel


class ShoppingListItem(BaseModel):
    ingredient: str
    amount: float | None
    unit: str | None
    recipes: list[str]


class ShoppingListResponse(BaseModel):
    items: list[ShoppingListItem]
