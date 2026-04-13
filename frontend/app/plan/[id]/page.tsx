"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ArrowLeft,
    ShoppingCart,
    Plus,
    Trash2,
    Loader2,
    ChefHat,
    GripVertical,
    Check,
    SkipForward,
    Star,
    RotateCcw,
    PartyPopper,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { ShoppingListModal } from "@/components/ShoppingListModal";
import { StarRating } from "@/components/StarRating";
import {
    mealPlansApi,
    recipesApi,
    ratingsApi,
    recipeImageUrl,
    type MealPlan,
    type MealPlanEntryFull,
    type EntryStatus,
    type Recipe,
    type RatingCreate,
} from "@/lib/api";

// ─── Add-Meal Dialog ──────────────────────────────────────────────────────────

function AddMealDialog({
    open,
    planId,
    onClose,
}: {
    open: boolean;
    planId: string;
    onClose: () => void;
}) {
    const [recipeId, setRecipeId] = useState<string>("");
    const qc = useQueryClient();

    const { data: recipes, isLoading: loadingRecipes } = useQuery({
        queryKey: ["recipes"],
        queryFn: () => recipesApi.list(),
        staleTime: 60_000,
    });

    const { mutate: addEntry, isPending } = useMutation({
        mutationFn: () =>
            mealPlansApi.addEntry(planId, { recipe_id: recipeId }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
            qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
            toast.success("Mahlzeit hinzugefügt");
            onClose();
            setRecipeId("");
        },
        onError: (e) => toast.error(e.message),
    });

    function submit() {
        if (!recipeId) return;
        addEntry();
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Mahlzeit hinzufügen</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 py-2">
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
                                        <SelectItem key={r.id} value={r.id}>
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

// ─── Rating Dialog ────────────────────────────────────────────────────────────

function RatingDialog({
    open,
    entry,
    onClose,
}: {
    open: boolean;
    entry: MealPlanEntryFull | null;
    onClose: () => void;
}) {
    const [score, setScore] = useState(5);
    const [comment, setComment] = useState("");
    const qc = useQueryClient();

    const { mutate: createRating, isPending } = useMutation({
        mutationFn: (data: RatingCreate) => ratingsApi.create(data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["ratings-summary"] });
            qc.invalidateQueries({ queryKey: ["ratings", entry?.recipe_id] });
            toast.success("Bewertung gespeichert");
            onClose();
            setScore(5);
            setComment("");
        },
        onError: (e) => toast.error(e.message),
    });

    function submit() {
        if (!entry) return;
        createRating({
            recipe_id: entry.recipe_id,
            meal_plan_entry_id: entry.id,
            score,
            comment: comment.trim() || undefined,
        });
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>
                        {entry?.recipe.name} bewerten
                    </DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 py-2">
                    <div className="flex justify-center">
                        <StarRating value={score} onChange={setScore} size="lg" />
                    </div>
                    <Textarea
                        placeholder="Kommentar (optional)…"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={3}
                    />
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} disabled={isPending}>
                        Überspringen
                    </Button>
                    <Button onClick={submit} disabled={isPending}>
                        {isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            "Bewerten"
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Next Meal Card ───────────────────────────────────────────────────────────

function NextMealCard({
    entry,
    planId,
    onCooked,
}: {
    entry: MealPlanEntryFull;
    planId: string;
    onCooked: (entry: MealPlanEntryFull) => void;
}) {
    const qc = useQueryClient();

    const { mutate: markCooked, isPending: pendingCooked } = useMutation({
        mutationFn: () =>
            mealPlansApi.updateEntryStatus(entry.id, { status: "cooked" }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
            qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
            onCooked(entry);
        },
        onError: (e) => toast.error(e.message),
    });

    const { mutate: markSkipped, isPending: pendingSkipped } = useMutation({
        mutationFn: () =>
            mealPlansApi.updateEntryStatus(entry.id, { status: "skipped" }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
            qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
            toast.success("Übersprungen");
        },
        onError: (e) => toast.error(e.message),
    });

    const isPending = pendingCooked || pendingSkipped;

    const imgUrl = recipeImageUrl(entry.recipe);

    return (
        <Card className="border-primary/40 bg-primary/5 overflow-hidden">
            {imgUrl && (
                <img
                    src={imgUrl}
                    alt={entry.recipe.name}
                    className="w-full aspect-[3/1] object-cover"
                />
            )}
            <CardContent className="p-4 flex flex-col gap-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                    Als nächstes
                </p>
                <div className="flex items-center justify-between gap-3">
                    <Link
                        href={`/recipes/${entry.recipe_id}`}
                        className="font-semibold text-base hover:underline truncate"
                    >
                        {entry.recipe.name}
                    </Link>
                    <Link href={`/recipes/${entry.recipe_id}/cook`}>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="shrink-0 text-muted-foreground hover:text-primary"
                            title="Kochmodus"
                        >
                            <ChefHat className="h-4 w-4" />
                        </Button>
                    </Link>
                </div>
                <div className="flex gap-2">
                    <Button
                        size="sm"
                        className="gap-1.5 flex-1"
                        onClick={() => markCooked()}
                        disabled={isPending}
                    >
                        {pendingCooked ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Check className="h-3.5 w-3.5" />
                        )}
                        Gekocht
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => markSkipped()}
                        disabled={isPending}
                    >
                        {pendingSkipped ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <SkipForward className="h-3.5 w-3.5" />
                        )}
                        Überspringen
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

// ─── Sortable Queue Card ──────────────────────────────────────────────────────

function SortableQueueCard({
    entry,
    planId,
    onRemove,
    onStatusChange,
}: {
    entry: MealPlanEntryFull;
    planId: string;
    onRemove: (id: string) => void;
    onStatusChange: (entry: MealPlanEntryFull, status: EntryStatus) => void;
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: entry.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    const isCooked = entry.status === "cooked";
    const isSkipped = entry.status === "skipped";

    return (
        <div ref={setNodeRef} style={style}>
            <Card
                className={
                    isCooked
                        ? "opacity-60"
                        : isSkipped
                        ? "opacity-50 border-dashed"
                        : ""
                }
            >
                <CardContent className="p-3 flex items-center gap-2">
                    <button
                        {...attributes}
                        {...listeners}
                        className="shrink-0 text-muted-foreground/50 hover:text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
                    >
                        <GripVertical className="h-4 w-4" />
                    </button>
                    {recipeImageUrl(entry.recipe) && (
                        <img
                            src={recipeImageUrl(entry.recipe)}
                            alt={entry.recipe.name}
                            className="h-10 w-10 rounded object-cover shrink-0"
                        />
                    )}
                    <div className="flex-1 min-w-0">
                        <Link
                            href={`/recipes/${entry.recipe_id}`}
                            className={`text-sm font-medium hover:underline truncate block ${
                                isCooked ? "line-through text-muted-foreground" : ""
                            }`}
                        >
                            {entry.recipe.name}
                        </Link>
                        {isCooked && (
                            <p className="text-xs text-muted-foreground">
                                Gekocht
                                {entry.recipe.avg_rating && (
                                    <span className="ml-1">
                                        · ★ {entry.recipe.avg_rating.toFixed(1)}
                                    </span>
                                )}
                            </p>
                        )}
                        {isSkipped && (
                            <p className="text-xs text-muted-foreground">Übersprungen</p>
                        )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        {(isCooked || isSkipped) && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-primary"
                                title="Zurücksetzen"
                                onClick={() => onStatusChange(entry, "planned")}
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                        )}
                        {!isCooked && (
                            <Link href={`/recipes/${entry.recipe_id}/cook`}>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                                    title="Kochmodus"
                                >
                                    <ChefHat className="h-3.5 w-3.5" />
                                </Button>
                            </Link>
                        )}
                        {isCooked && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-yellow-500"
                                title="Bewerten"
                                onClick={() => onStatusChange(entry, "cooked")}
                            >
                                <Star className="h-3.5 w-3.5" />
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => onRemove(entry.id)}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────

function WeekProgress({ entries }: { entries: MealPlanEntryFull[] }) {
    const total = entries.length;
    const cooked = entries.filter((e) => e.status === "cooked").length;
    const pct = total > 0 ? Math.round((cooked / total) * 100) : 0;

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
                <span>{cooked} von {total} gekocht</span>
                <span>{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PlanDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id: planId } = use(params);
    const router = useRouter();
    const qc = useQueryClient();

    const [showShopping, setShowShopping] = useState(false);
    const [showAdd, setShowAdd] = useState(false);
    const [ratingEntry, setRatingEntry] = useState<MealPlanEntryFull | null>(null);

    const { data: plan, isLoading } = useQuery({
        queryKey: ["meal-plan", planId],
        queryFn: () => mealPlansApi.get(planId),
    });

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
    );

    const { mutate: removeEntry } = useMutation({
        mutationFn: (entryId: string) => mealPlansApi.removeEntry(planId, entryId),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
            qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
            toast.success("Mahlzeit entfernt");
        },
        onError: (e) => toast.error(e.message),
    });

    const { mutate: reorder } = useMutation({
        mutationFn: (entryIds: string[]) =>
            mealPlansApi.reorder(planId, { entry_ids: entryIds }),
        onError: (e) => {
            toast.error(e.message);
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
        },
    });

    const { mutate: changeStatus } = useMutation({
        mutationFn: ({ entryId, status }: { entryId: string; status: EntryStatus }) =>
            mealPlansApi.updateEntryStatus(entryId, { status }),
        onSuccess: (_data, { status }) => {
            qc.invalidateQueries({ queryKey: ["meal-plan", planId] });
            qc.invalidateQueries({ queryKey: ["meal-plan-current"] });
            if (status === "planned") toast.success("Zurückgesetzt");
            if (status === "skipped") toast.success("Übersprungen");
        },
        onError: (e) => toast.error(e.message),
    });

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (!over || active.id === over.id || !plan) return;

        const oldIndex = plan.entries.findIndex((e) => e.id === active.id);
        const newIndex = plan.entries.findIndex((e) => e.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(plan.entries, oldIndex, newIndex);

        // Optimistic update
        qc.setQueryData<MealPlan>(["meal-plan", planId], (old) =>
            old ? { ...old, entries: reordered } : old
        );

        reorder(reordered.map((e) => e.id));
    }

    function handleCookedAction(entry: MealPlanEntryFull) {
        setRatingEntry(entry);
    }

    function handleStatusChange(entry: MealPlanEntryFull, status: EntryStatus) {
        if (status === "cooked") {
            // Open rating dialog instead of just marking cooked
            setRatingEntry(entry);
        } else {
            changeStatus({ entryId: entry.id, status });
        }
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

    const planTitle = plan.name
        ?? (plan.week_start
            ? format(parseISO(plan.week_start), "'KW' w – d. MMMM yyyy", { locale: de })
            : format(parseISO(plan.created_at), "d. MMMM yyyy", { locale: de }));

    const isComplete =
        plan.entries.length > 0 &&
        plan.entries.every((e) => e.status === "cooked" || e.status === "skipped");

    const nextEntry = plan.entries.find((e) => e.is_next);
    const queueEntries = plan.entries.filter((e) => e.status !== "cooked");
    const cookedEntries = plan.entries.filter((e) => e.status === "cooked");

    return (
        <div className="max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-4 py-6 flex flex-col gap-6">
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
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl font-bold truncate">{planTitle}</h1>
                        {plan.is_active && (
                            <Badge variant="default" className="text-xs shrink-0">Aktiv</Badge>
                        )}
                    </div>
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

            {/* Progress — always full width */}
            {plan.entries.length > 0 && <WeekProgress entries={plan.entries} />}

            {/* Two-column layout on lg+ */}
            <div className="flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8">
                {/* Main column: completion banner + next meal + queue */}
                <div className="lg:col-span-2 flex flex-col gap-6">
                    {isComplete && (
                        <Card className="border-green-500/40 bg-green-500/5">
                            <CardContent className="p-4 flex flex-col gap-3 items-center text-center">
                                <PartyPopper className="h-8 w-8 text-green-600" />
                                <div>
                                    <p className="font-semibold">Plan abgeschlossen!</p>
                                    <p className="text-sm text-muted-foreground">Alle Mahlzeiten wurden gekocht oder übersprungen.</p>
                                </div>
                                <Button size="sm" onClick={() => router.push("/plan")}>
                                    Neuen Plan erstellen
                                </Button>
                            </CardContent>
                        </Card>
                    )}

                    {nextEntry && (
                        <NextMealCard
                            entry={nextEntry}
                            planId={planId}
                            onCooked={handleCookedAction}
                        />
                    )}

                    {/* Queue */}
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                                Warteschlange
                            </h2>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="gap-1.5 h-7 text-muted-foreground hover:text-primary"
                                onClick={() => setShowAdd(true)}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Hinzufügen
                            </Button>
                        </div>

                        {queueEntries.length === 0 ? (
                            <div className="flex flex-col items-center gap-3 py-8 text-center text-muted-foreground">
                                <p className="text-sm">Keine Mahlzeiten geplant.</p>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1.5"
                                    onClick={() => setShowAdd(true)}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Mahlzeit hinzufügen
                                </Button>
                            </div>
                        ) : (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={handleDragEnd}
                            >
                                <SortableContext
                                    items={queueEntries.map((e) => e.id)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    <div className="flex flex-col gap-2">
                                        {queueEntries.map((entry) => (
                                            <SortableQueueCard
                                                key={entry.id}
                                                entry={entry}
                                                planId={planId}
                                                onRemove={(id) => removeEntry(id)}
                                                onStatusChange={handleStatusChange}
                                            />
                                        ))}
                                    </div>
                                </SortableContext>
                            </DndContext>
                        )}
                    </div>
                </div>

                {/* Sidebar: cooked history */}
                {cookedEntries.length > 0 && (
                    <div className="flex flex-col gap-3">
                        <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                            Gekocht ({cookedEntries.length})
                        </h2>
                        <div className="flex flex-col gap-2">
                            {cookedEntries.map((entry) => (
                                <SortableQueueCard
                                    key={entry.id}
                                    entry={entry}
                                    planId={planId}
                                    onRemove={(id) => removeEntry(id)}
                                    onStatusChange={handleStatusChange}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* FAB add */}
            <div className="fixed bottom-[calc(var(--bottom-nav-h)+1rem)] right-4 sm:hidden">
                <Button
                    size="icon"
                    className="h-14 w-14 rounded-full shadow-lg"
                    onClick={() => setShowAdd(true)}
                >
                    <Plus className="h-6 w-6" />
                </Button>
            </div>

            <AddMealDialog
                open={showAdd}
                planId={planId}
                onClose={() => setShowAdd(false)}
            />

            <RatingDialog
                open={ratingEntry !== null}
                entry={ratingEntry}
                onClose={() => setRatingEntry(null)}
            />

            <ShoppingListModal
                planId={planId}
                open={showShopping}
                onClose={() => setShowShopping(false)}
            />
        </div>
    );
}
