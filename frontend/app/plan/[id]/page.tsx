"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import {
  ArrowLeft,
  ShoppingCart,
  Plus,
  Trash2,
  Loader2,
  ChefHat,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ShoppingListModal } from "@/components/ShoppingListModal";
import {
  mealPlansApi,
  recipesApi,
  DAY_LABELS,
  MEAL_LABELS,
  DAYS_ORDER,
  type DayOfWeek,
  type MealType,
  type MealPlanEntryCreate,
  type Recipe,
} from "@/lib/api";

// ─── Add-Meal Dialog ──────────────────────────────────────────────────────────

function AddMealDialog({
  open,
  planId,
  prefillDay,
  prefillMeal,
  onClose,
}: {
  open: boolean;
  planId: string;
  prefillDay?: DayOfWeek;
  prefillMeal?: MealType;
  onClose: () => void;
}) {
  const [day, setDay] = useState<DayOfWeek>(prefillDay ?? "montag");
  const [meal, setMeal] = useState<MealType>(prefillMeal ?? "mittagessen");
  const [recipeId, setRecipeId] = useState<string>("");

  const qc = useQueryClient();

  const { data: recipes, isLoading: loadingRecipes } = useQuery({
    queryKey: ["recipes"],
    queryFn: () => recipesApi.list(),
    staleTime: 60_000,
  });

  const { data: plan } = useQuery({
    queryKey: ["meal-plan", planId],
    queryFn: () => mealPlansApi.get(planId),
  });

  // Filter out recipes already assigned to this slot
  const usedRecipeIds = new Set(
    (plan?.entries ?? [])
      .filter((e) => e.day_of_week === day && e.meal_type === meal)
      .map((e) => e.recipe_id)
  );

  const { mutate: addEntry, isPending } = useMutation({
    mutationFn: (entry: MealPlanEntryCreate) =>
      mealPlansApi.update(planId, {
        entries: [...(plan?.entries ?? []).map((e) => ({
          recipe_id: e.recipe_id,
          day_of_week: e.day_of_week,
          meal_type: e.meal_type,
          planned_servings: e.planned_servings,
        })), entry],
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
      qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
      qc.invalidateQueries({ queryKey: ["shopping-list", planId] });
      toast.success("Mahlzeit hinzugefügt");
      onClose();
      setRecipeId("");
    },
    onError: (e) => toast.error(e.message),
  });

  function submit() {
    if (!recipeId) return;
    addEntry({ recipe_id: recipeId, day_of_week: day, meal_type: meal });
  }

  // Reset selections when prefill changes
  useState(() => {
    if (prefillDay) setDay(prefillDay);
    if (prefillMeal) setMeal(prefillMeal);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Mahlzeit hinzufügen</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">Tag</label>
            <Select value={day} onValueChange={(v) => setDay(v as DayOfWeek)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAYS_ORDER.map((d) => (
                  <SelectItem key={d} value={d}>
                    {DAY_LABELS[d]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">Mahlzeit</label>
            <Select value={meal} onValueChange={(v) => setMeal(v as MealType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["frühstück", "mittagessen", "abendessen"] as MealType[]).map((m) => (
                  <SelectItem key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">Rezept</label>
            {loadingRecipes ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Select value={recipeId} onValueChange={setRecipeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Rezept wählen…" />
                </SelectTrigger>
                <SelectContent>
                  {(recipes ?? []).map((r: Recipe) => (
                    <SelectItem
                      key={r.id}
                      value={r.id}
                      disabled={usedRecipeIds.has(r.id)}
                    >
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            Abbrechen
          </Button>
          <Button onClick={submit} disabled={isPending || !recipeId}>
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Hinzufügen"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Meal Slot ────────────────────────────────────────────────────────────────

function MealSlot({
  planId,
  day,
  meal,
  entry,
  onAdd,
  onRemove,
}: {
  planId: string;
  day: DayOfWeek;
  meal: MealType;
  entry?: { id: string; recipe_id: string; recipe: { name: string } };
  onAdd: (day: DayOfWeek, meal: MealType) => void;
  onRemove: (entryId: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 min-h-[2.5rem]">
      <span className="text-xs text-muted-foreground w-20 shrink-0">
        {MEAL_LABELS[meal]}
      </span>
      {entry ? (
        <div className="flex-1 flex items-center gap-1 min-w-0">
          <Link
            href={`/recipes/${entry.recipe_id}`}
            className="flex-1 text-sm font-medium hover:underline truncate"
          >
            {entry.recipe.name}
          </Link>
          <Link href={`/recipes/${entry.recipe_id}/cook`}>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-primary"
              title="Kochmodus"
            >
              <ChefHat className="h-3.5 w-3.5" />
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={() => onRemove(entry.id)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <button
          onClick={() => onAdd(day, meal)}
          className="flex-1 flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors group"
        >
          <Plus className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="italic">— leer —</span>
        </button>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const MEAL_ORDER: MealType[] = ["frühstück", "mittagessen", "abendessen"];

export default function PlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: planId } = use(params);
  const router = useRouter();
  const qc = useQueryClient();

  const [showShopping, setShowShopping] = useState(false);
  const [addDialog, setAddDialog] = useState<{
    open: boolean;
    day?: DayOfWeek;
    meal?: MealType;
  }>({ open: false });

  const { data: plan, isLoading } = useQuery({
    queryKey: ["meal-plan", planId],
    queryFn: () => mealPlansApi.get(planId),
  });

  const { mutate: removeEntry } = useMutation({
    mutationFn: async (entryId: string) => {
      const remaining = (plan?.entries ?? [])
        .filter((e) => e.id !== entryId)
        .map((e) => ({
          recipe_id: e.recipe_id,
          day_of_week: e.day_of_week,
          meal_type: e.meal_type,
          planned_servings: e.planned_servings,
        }));
      return mealPlansApi.update(planId, { entries: remaining });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
      qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
      qc.invalidateQueries({ queryKey: ["shopping-list", planId] });
      toast.success("Mahlzeit entfernt");
    },
    onError: (e) => toast.error(e.message),
  });

  function openAdd(day?: DayOfWeek, meal?: MealType) {
    setAddDialog({ open: true, day, meal });
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6">
        <p className="text-muted-foreground">Plan nicht gefunden.</p>
        <Button variant="link" onClick={() => router.back()}>
          Zurück
        </Button>
      </div>
    );
  }

  const weekStart = parseISO(plan.week_start);
  const weekLabel = format(weekStart, "'KW' w – d. MMMM yyyy", { locale: de });

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="-ml-2"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold truncate">{weekLabel}</h1>
          <p className="text-xs text-muted-foreground">
            {plan.servings} Portionen
            {plan.notes ? ` · ${plan.notes}` : ""}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 shrink-0"
          onClick={() => setShowShopping(true)}
        >
          <ShoppingCart className="h-4 w-4" />
          <span className="hidden sm:inline">Einkaufsliste</span>
        </Button>
      </div>

      {/* Day cards */}
      <div className="flex flex-col gap-4">
        {DAYS_ORDER.map((day) => {
          const dayEntries = plan.entries.filter((e) => e.day_of_week === day);

          return (
            <Card key={day}>
              <CardContent className="p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm">{DAY_LABELS[day]}</h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                    onClick={() => openAdd(day)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-col gap-1 divide-y divide-border">
                  {MEAL_ORDER.map((meal) => {
                    const entry = dayEntries.find((e) => e.meal_type === meal);
                    return (
                      <div key={meal} className="pt-1 first:pt-0">
                        <MealSlot
                          planId={planId}
                          day={day}
                          meal={meal}
                          entry={entry}
                          onAdd={openAdd}
                          onRemove={(id) => removeEntry(id)}
                        />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* FAB add */}
      <div className="fixed bottom-[calc(var(--bottom-nav-h)+1rem)] right-4 sm:hidden">
        <Button size="icon" className="h-14 w-14 rounded-full shadow-lg" onClick={() => openAdd()}>
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      <AddMealDialog
        open={addDialog.open}
        planId={planId}
        prefillDay={addDialog.day}
        prefillMeal={addDialog.meal}
        onClose={() => setAddDialog({ open: false })}
      />

      <ShoppingListModal
        planId={planId}
        open={showShopping}
        onClose={() => setShowShopping(false)}
      />
    </div>
  );
}
