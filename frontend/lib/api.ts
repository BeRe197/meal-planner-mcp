// Typed API client for the meal-planner backend
// Relative URL — nginx proxies /api/* to the backend, so this works for both
// dev (access via http://localhost) and production.
const API_BASE = "/api/v1";

// ─── Enums ────────────────────────────────────────────────────────────────────

export type Difficulty = "einfach" | "mittel" | "schwer";
export type DayOfWeek =
    | "montag"
    | "dienstag"
    | "mittwoch"
    | "donnerstag"
    | "freitag"
    | "samstag"
    | "sonntag";
export type MealType = "frühstück" | "mittagessen" | "abendessen";
export type EntryStatus = "planned" | "cooked" | "skipped";

// ─── Response Types ───────────────────────────────────────────────────────────

export interface Ingredient {
    id: string;
    name: string;
    unit?: string;
    created_at: string;
}

export interface RecipeIngredient {
    id: string;
    ingredient_id: string;
    ingredient_name: string;
    amount?: number;
    unit?: string;
    notes?: string;
}

export interface Recipe {
    id: string;
    name: string;
    description?: string;
    servings: number;
    prep_time_minutes?: number;
    cook_time_minutes?: number;
    difficulty: Difficulty;
    instructions: string[];
    tags: string[];
    source?: string;
    image_path?: string | null;
    created_at: string;
    updated_at: string;
    is_active: boolean;
    ingredients: RecipeIngredient[];
    avg_rating?: number;
    rating_count: number;
}

export interface MealPlanEntrySimple {
    id: string;
    recipe_id: string;
    recipe_name: string;
    day_of_week?: DayOfWeek;
    meal_type?: MealType;
    planned_servings?: number;
    queue_order: number;
    status: EntryStatus;
    cooked_at?: string;
}

export interface MealPlanEntryFull {
    id: string;
    recipe_id: string;
    day_of_week?: DayOfWeek;
    meal_type?: MealType;
    planned_servings?: number;
    queue_order: number;
    status: EntryStatus;
    is_next: boolean;
    cooked_at?: string;
    recipe: Recipe;
}

export interface MealPlanList {
    id: string;
    week_start?: string;
    name?: string;
    is_active: boolean;
    servings: number;
    notes?: string;
    generated_by?: string;
    created_at: string;
    entries: MealPlanEntrySimple[];
}

export interface MealPlan {
    id: string;
    week_start?: string;
    name?: string;
    is_active: boolean;
    servings: number;
    notes?: string;
    generated_by?: string;
    created_at: string;
    entries: MealPlanEntryFull[];
}

export interface Rating {
    id: string;
    recipe_id: string;
    meal_plan_entry_id?: string;
    score: number;
    comment?: string;
    cooked_on?: string;
    created_at: string;
}

export interface RatingSummaryItem {
    recipe_id: string;
    recipe_name: string;
    avg_score: number;
    rating_count: number;
    image_path?: string | null;
}

export interface ShoppingListItem {
    ingredient: string;
    amount?: number;
    unit?: string;
    recipes: string[];
}

export interface ShoppingList {
    items: ShoppingListItem[];
}

// ─── Create / Update Types ────────────────────────────────────────────────────

export interface RecipeIngredientCreate {
    ingredient_id: string;
    amount?: number;
    unit?: string;
    notes?: string;
}

export interface RecipeCreate {
    name: string;
    description?: string;
    servings?: number;
    prep_time_minutes?: number;
    cook_time_minutes?: number;
    difficulty?: Difficulty;
    instructions?: string[];
    tags?: string[];
    source?: string;
    ingredients?: RecipeIngredientCreate[];
}

export interface RecipeUpdate {
    name?: string;
    description?: string;
    servings?: number;
    prep_time_minutes?: number;
    cook_time_minutes?: number;
    difficulty?: Difficulty;
    instructions?: string[];
    tags?: string[];
    source?: string;
    ingredients?: RecipeIngredientCreate[];
}

export interface MealPlanEntryCreate {
    recipe_id: string;
    day_of_week?: DayOfWeek;
    meal_type?: MealType;
    planned_servings?: number;
    queue_order?: number;
}

export interface MealPlanCreate {
    name?: string;
    is_active?: boolean;
    servings?: number;
    notes?: string;
    generated_by?: string;
    entries?: MealPlanEntryCreate[];
}

export interface MealPlanUpdate {
    name?: string;
    is_active?: boolean;
    servings?: number;
    notes?: string;
    generated_by?: string;
}

export interface EntryStatusUpdate {
    status: EntryStatus;
    cooked_at?: string;
}

export interface ReorderRequest {
    entry_ids: string[];
}

export interface RatingCreate {
    recipe_id: string;
    meal_plan_entry_id?: string;
    score: number;
    comment?: string;
    cooked_on?: string;
}

export interface RatingUpdate {
    score?: number;
    comment?: string;
    cooked_on?: string;
}

export interface IngredientCreate {
    name: string;
    unit?: string;
}

// ─── HTTP helper ──────────────────────────────────────────────────────────────

async function request<T>(
    endpoint: string,
    options?: RequestInit
): Promise<T> {
    const url = `${API_BASE}${endpoint}`;
    const res = await fetch(url, {
        headers: { "Content-Type": "application/json", ...options?.headers },
        ...options,
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        throw new Error(err.detail ?? `HTTP ${res.status}`);
    }

    if (res.status === 204) return undefined as T;
    return res.json();
}

// ─── Recipes ──────────────────────────────────────────────────────────────────

export const recipesApi = {
    list: (params?: {
        tags?: string[];
        search?: string;
        difficulty?: Difficulty;
        max_prep_minutes?: number;
        min_rating?: number;
        sort_by?: string;
    }): Promise<Recipe[]> => {
        const q = new URLSearchParams();
        params?.tags?.forEach((t) => q.append("tags", t));
        if (params?.search) q.set("search", params.search);
        if (params?.difficulty) q.set("difficulty", params.difficulty);
        if (params?.max_prep_minutes)
            q.set("max_prep_minutes", String(params.max_prep_minutes));
        if (params?.min_rating)
            q.set("min_rating", String(params.min_rating));
        if (params?.sort_by)
            q.set("sort_by", params.sort_by);
        const qs = q.toString();
        return request<Recipe[]>(`/recipes${qs ? `?${qs}` : ""}`);
    },

    tags: (): Promise<string[]> => request<string[]>("/recipes/tags"),

    get: (id: string): Promise<Recipe> => request<Recipe>(`/recipes/${id}`),

    create: (data: RecipeCreate): Promise<Recipe> =>
        request<Recipe>("/recipes", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    update: (id: string, data: RecipeUpdate): Promise<Recipe> =>
        request<Recipe>(`/recipes/${id}`, {
            method: "PUT",
            body: JSON.stringify(data),
        }),

    delete: (id: string): Promise<void> =>
        request<void>(`/recipes/${id}`, { method: "DELETE" }),

    uploadImage: async (id: string, file: File): Promise<Recipe> => {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(`${API_BASE}/recipes/${id}/image`, {
            method: "POST",
            body: formData,
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
            throw new Error(err.detail ?? `HTTP ${res.status}`);
        }
        return res.json();
    },

    uploadImageFromUrl: (id: string, url: string): Promise<Recipe> =>
        request<Recipe>(`/recipes/${id}/image-from-url`, {
            method: "POST",
            body: JSON.stringify({ url }),
        }),

    deleteImage: (id: string): Promise<void> =>
        request<void>(`/recipes/${id}/image`, { method: "DELETE" }),
};

// ─── Ingredients ──────────────────────────────────────────────────────────────

export const ingredientsApi = {
    list: (): Promise<Ingredient[]> => request<Ingredient[]>("/ingredients"),

    create: (data: IngredientCreate): Promise<Ingredient> =>
        request<Ingredient>("/ingredients", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    findOrCreate: async (name: string, unit?: string): Promise<Ingredient> => {
        try {
            return await ingredientsApi.create({ name, unit });
        } catch (e) {
            // 409 = already exists → fetch and find by name
            if (e instanceof Error && e.message.includes("409")) {
                throw e;
            }
            // re-throw fetch errors
            throw e;
        }
    },
};

// ─── Meal Plans ───────────────────────────────────────────────────────────────

export const mealPlansApi = {
    list: (): Promise<MealPlanList[]> => request<MealPlanList[]>("/meal-plans"),

    getCurrent: (): Promise<MealPlan> =>
        request<MealPlan>("/meal-plans/current"),

    get: (id: string): Promise<MealPlan> =>
        request<MealPlan>(`/meal-plans/${id}`),

    create: (data: MealPlanCreate): Promise<MealPlan> =>
        request<MealPlan>("/meal-plans", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    update: (id: string, data: MealPlanUpdate): Promise<MealPlan> =>
        request<MealPlan>(`/meal-plans/${id}`, {
            method: "PUT",
            body: JSON.stringify(data),
        }),

    delete: (id: string): Promise<void> =>
        request<void>(`/meal-plans/${id}`, { method: "DELETE" }),

    addEntry: (planId: string, data: MealPlanEntryCreate): Promise<MealPlanEntryFull> =>
        request<MealPlanEntryFull>(`/meal-plans/${planId}/entries`, {
            method: "POST",
            body: JSON.stringify(data),
        }),

    removeEntry: (planId: string, entryId: string): Promise<void> =>
        request<void>(`/meal-plans/${planId}/entries/${entryId}`, { method: "DELETE" }),

    reorder: (planId: string, data: ReorderRequest): Promise<MealPlan> =>
        request<MealPlan>(`/meal-plans/${planId}/reorder`, {
            method: "PUT",
            body: JSON.stringify(data),
        }),

    updateEntryStatus: (entryId: string, data: EntryStatusUpdate): Promise<MealPlanEntryFull> =>
        request<MealPlanEntryFull>(`/meal-plans/entries/${entryId}/status`, {
            method: "PATCH",
            body: JSON.stringify(data),
        }),

    getShoppingList: (id: string): Promise<ShoppingList> =>
        request<ShoppingList>(`/meal-plans/${id}/shopping-list`),

    getShoppingListText: async (id: string): Promise<string> => {
        const res = await fetch(
            `${API_BASE}/meal-plans/${id}/shopping-list?format=text`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
    },
};

// ─── Ratings ──────────────────────────────────────────────────────────────────

export const ratingsApi = {
    create: (data: RatingCreate): Promise<Rating> =>
        request<Rating>("/ratings", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    update: (id: string, data: RatingUpdate): Promise<Rating> =>
        request<Rating>(`/ratings/${id}`, {
            method: "PUT",
            body: JSON.stringify(data),
        }),

    delete: (id: string): Promise<void> =>
        request<void>(`/ratings/${id}`, { method: "DELETE" }),

    forRecipe: (recipeId: string): Promise<Rating[]> =>
        request<Rating[]>(`/ratings/recipe/${recipeId}`),

    summary: (): Promise<RatingSummaryItem[]> =>
        request<RatingSummaryItem[]>("/ratings/summary"),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const DAY_LABELS: Record<DayOfWeek, string> = {
    montag: "Montag",
    dienstag: "Dienstag",
    mittwoch: "Mittwoch",
    donnerstag: "Donnerstag",
    freitag: "Freitag",
    samstag: "Samstag",
    sonntag: "Sonntag",
};

export const MEAL_LABELS: Record<MealType, string> = {
    "frühstück": "Frühstück",
    mittagessen: "Mittagessen",
    abendessen: "Abendessen",
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
    einfach: "Einfach",
    mittel: "Mittel",
    schwer: "Schwer",
};

export const DAYS_ORDER: DayOfWeek[] = [
    "montag",
    "dienstag",
    "mittwoch",
    "donnerstag",
    "freitag",
    "samstag",
    "sonntag",
];

export function totalTime(recipe: Recipe): number | undefined {
    const prep = recipe.prep_time_minutes ?? 0;
    const cook = recipe.cook_time_minutes ?? 0;
    const total = prep + cook;
    return total > 0 ? total : undefined;
}

export function formatTime(minutes: number): string {
    if (minutes < 60) return `${minutes} Min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h} Std ${m} Min` : `${h} Std`;
}

export function recipeImageUrl(recipe: Recipe): string | undefined {
    if (!recipe.image_path) return undefined;
    return `/uploads/${recipe.image_path}?v=${new Date(recipe.updated_at).getTime()}`;
}

export function imagePathUrl(imagePath: string | null | undefined): string | undefined {
    if (!imagePath) return undefined;
    return `/uploads/${imagePath}`;
}
