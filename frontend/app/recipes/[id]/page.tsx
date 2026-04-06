"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChefHat,
  Clock,
  Edit,
  Loader2,
  Trash2,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { StarRating } from "@/components/StarRating";
import {
  recipesApi,
  ratingsApi,
  recipeImageUrl,
  totalTime,
  formatTime,
  DIFFICULTY_LABELS,
  type RatingCreate,
  type RatingUpdate,
  type Rating,
} from "@/lib/api";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";

// ─── Rating Form ──────────────────────────────────────────────────────────────

function RatingForm({ recipeId }: { recipeId: string }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [cookedOn, setCookedOn] = useState(() => new Date().toISOString().split('T')[0]);
  const qc = useQueryClient();

  const { mutate, isPending } = useMutation({
    mutationFn: (data: RatingCreate) => ratingsApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ratings", recipeId] });
      qc.invalidateQueries({ queryKey: ["ratings-summary"] });
      toast.success("Bewertung gespeichert");
      setScore(0);
      setComment("");
      setCookedOn(new Date().toISOString().split('T')[0]);
    },
    onError: (e) => toast.error(e.message),
  });

  function submit() {
    if (score === 0) return;
    mutate({
      recipe_id: recipeId,
      score,
      comment: comment.trim() || undefined,
      cooked_on: cookedOn || undefined,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Deine Bewertung</Label>
        <StarRating value={score} onChange={setScore} size="lg" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cookedOn">Gekocht am</Label>
        <Input
          id="cookedOn"
          type="date"
          value={cookedOn}
          onChange={(e) => setCookedOn(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="comment">Kommentar (optional)</Label>
        <Textarea
          id="comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Was hat dir gefallen oder nicht?"
          rows={2}
        />
      </div>
      <Button
        onClick={submit}
        disabled={isPending || score === 0}
        className="self-start"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          "Bewertung abgeben"
        )}
      </Button>
    </div>
  );
}

// ─── Edit Rating Dialog ───────────────────────────────────────────────────────

function EditRatingDialog({
  rating,
  recipeId,
  open,
  onOpenChange,
}: {
  rating: Rating;
  recipeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [score, setScore] = useState(rating.score);
  const [comment, setComment] = useState(rating.comment || "");
  const [cookedOn, setCookedOn] = useState(rating.cooked_on || "");
  const qc = useQueryClient();

  const { mutate, isPending } = useMutation({
    mutationFn: (data: RatingUpdate) => ratingsApi.update(rating.id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ratings", recipeId] });
      qc.invalidateQueries({ queryKey: ["ratings-summary"] });
      toast.success("Bewertung aktualisiert");
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  function submit() {
    if (score === 0) return;
    mutate({
      score,
      comment: comment.trim() || undefined,
      cooked_on: cookedOn || undefined,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Bewertung bearbeiten</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="flex flex-col gap-1.5">
            <Label>Deine Bewertung</Label>
            <StarRating value={score} onChange={setScore} size="lg" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="editCookedOn">Gekocht am</Label>
            <Input
              id="editCookedOn"
              type="date"
              value={cookedOn}
              onChange={(e) => setCookedOn(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="editComment">Kommentar (optional)</Label>
            <Textarea
              id="editComment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Was hat dir gefallen oder nicht?"
              rows={3}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Abbrechen</Button>
          </DialogClose>
          <Button onClick={submit} disabled={isPending || score === 0}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RecipeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const qc = useQueryClient();

  const { data: recipe, isLoading } = useQuery({
    queryKey: ["recipe", id],
    queryFn: () => recipesApi.get(id),
  });

  const { data: ratings } = useQuery({
    queryKey: ["ratings", id],
    queryFn: () => ratingsApi.forRecipe(id),
    enabled: !!id,
  });

  const { mutate: deleteRecipe, isPending: isDeleting } = useMutation({
    mutationFn: () => recipesApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recipes"] });
      toast.success("Rezept gelöscht");
      router.push("/recipes");
    },
    onError: (e) => toast.error(e.message),
  });

  function handleDelete() {
    if (confirm("Rezept wirklich löschen?")) deleteRecipe();
  }

  const { mutate: deleteRating } = useMutation({
    mutationFn: (ratingId: string) => ratingsApi.delete(ratingId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ratings", id] });
      qc.invalidateQueries({ queryKey: ["ratings-summary"] });
      toast.success("Bewertung gelöscht");
    },
    onError: (e) => toast.error(e.message),
  });

  function handleDeleteRating(ratingId: string) {
    if (confirm("Bewertung wirklich löschen?")) deleteRating(ratingId);
  }

  const [editingRating, setEditingRating] = useState<Rating | null>(null);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!recipe) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6">
        <p className="text-muted-foreground">Rezept nicht gefunden.</p>
        <Button variant="link" onClick={() => router.back()}>
          Zurück
        </Button>
      </div>
    );
  }

  const total = totalTime(recipe);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="-ml-2 shrink-0"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="flex-1 text-xl font-bold leading-tight">{recipe.name}</h1>
        <div className="flex items-center gap-1 shrink-0">
          <Link href={`/recipes/${id}/cook`}>
            <Button variant="ghost" size="icon" title="Kochmodus">
              <ChefHat className="h-5 w-5" />
            </Button>
          </Link>
          <Link href={`/recipes/${id}/edit`}>
            <Button variant="ghost" size="icon" title="Bearbeiten">
              <Edit className="h-5 w-5" />
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDelete}
            disabled={isDeleting}
            className="text-muted-foreground hover:text-destructive"
            title="Löschen"
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>

      {/* Hero image */}
      {recipeImageUrl(recipe) && (
        <div className="rounded-lg overflow-hidden">
          <img
            src={recipeImageUrl(recipe)}
            alt={recipe.name}
            className="w-full aspect-[16/9] object-cover"
          />
        </div>
      )}

      {/* Meta badges */}
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">{DIFFICULTY_LABELS[recipe.difficulty]}</Badge>
        <Badge variant="outline" className="gap-1">
          <Users className="h-3 w-3" />
          {recipe.servings} Portionen
        </Badge>
        {recipe.prep_time_minutes != null && (
          <Badge variant="outline" className="gap-1">
            <Clock className="h-3 w-3" />
            Vorbereitung: {formatTime(recipe.prep_time_minutes)}
          </Badge>
        )}
        {recipe.cook_time_minutes != null && (
          <Badge variant="outline" className="gap-1">
            <Clock className="h-3 w-3" />
            Kochzeit: {formatTime(recipe.cook_time_minutes)}
          </Badge>
        )}
        {total != null && (
          <Badge variant="outline" className="gap-1">
            <Clock className="h-3 w-3" />
            Gesamt: {formatTime(total)}
          </Badge>
        )}
        {recipe.avg_rating != null && (
          <div className="flex items-center gap-1">
            <StarRating value={Math.round(recipe.avg_rating)} size="sm" />
            <span className="text-xs text-muted-foreground">
              ({recipe.rating_count})
            </span>
          </div>
        )}
      </div>

      {/* Tags */}
      {recipe.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {recipe.tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-xs">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      {/* Description */}
      {recipe.description && (
        <p className="text-sm text-muted-foreground leading-relaxed">
          {recipe.description}
        </p>
      )}

      {/* Source */}
      {recipe.source && (
        <p className="text-xs text-muted-foreground">
          Quelle:{" "}
          {recipe.source.startsWith("http") ? (
            <a
              href={recipe.source}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-primary"
            >
              {recipe.source}
            </a>
          ) : (
            recipe.source
          )}
        </p>
      )}

      <Separator />

      {/* Ingredients */}
      {recipe.ingredients.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Zutaten</h2>
          <ul className="flex flex-col gap-1.5">
            {recipe.ingredients.map((ing) => (
              <li key={ing.id} className="flex items-baseline gap-2 text-sm">
                <span className="text-muted-foreground w-20 shrink-0 text-right">
                  {ing.amount != null ? ing.amount : ""}
                  {ing.unit ? ` ${ing.unit}` : ""}
                </span>
                <span className="font-medium">{ing.ingredient_name}</span>
                {ing.notes && (
                  <span className="text-muted-foreground text-xs">
                    ({ing.notes})
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {recipe.ingredients.length > 0 && recipe.instructions.length > 0 && (
        <Separator />
      )}

      {/* Instructions */}
      {recipe.instructions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Zubereitung</h2>
          <ol className="flex flex-col gap-4">
            {recipe.instructions.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex-shrink-0 h-6 w-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                  {i + 1}
                </span>
                <p className="text-sm leading-relaxed pt-0.5">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <Separator />

      {/* Ratings */}
      <section className="flex flex-col gap-4">
        <h2 className="font-semibold">Bewertungen</h2>

        <RatingForm recipeId={id} />

        {ratings && ratings.length > 0 && (
          <>
            <Separator />
            <div className="flex flex-col gap-3">
              {ratings.map((r) => (
                <Card key={r.id} className="relative group">
                  <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setEditingRating(r)}
                    >
                      <Edit className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:text-destructive"
                      onClick={() => handleDeleteRating(r.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <CardContent className="p-3 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 pr-16">
                      <StarRating value={r.score} size="sm" />
                      <span className="text-xs text-muted-foreground">
                        {r.cooked_on
                          ? format(parseISO(r.cooked_on), "d. MMM yyyy", { locale: de })
                          : format(parseISO(r.created_at), "d. MMM yyyy", { locale: de })}
                      </span>
                    </div>
                    {r.comment && (
                      <p className="text-sm text-muted-foreground">{r.comment}</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
            {editingRating && (
              <EditRatingDialog
                rating={editingRating}
                recipeId={id}
                open={!!editingRating}
                onOpenChange={(open) => !open && setEditingRating(null)}
              />
            )}
          </>
        )}
      </section>

      {/* Cook mode FAB */}
      <div className="fixed bottom-[calc(var(--bottom-nav-h)+1rem)] right-4 sm:hidden">
        <Link href={`/recipes/${id}/cook`}>
          <Button size="icon" className="h-14 w-14 rounded-full shadow-lg">
            <ChefHat className="h-6 w-6" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
