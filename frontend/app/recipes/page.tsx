"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Plus, Search, Loader2, X, Star, ChevronDown, ChevronUp } from "lucide-react";
import { useState, useDeferredValue } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RecipeCard } from "@/components/RecipeCard";
import { recipesApi, DIFFICULTY_LABELS, type Difficulty } from "@/lib/api";

const DIFFICULTIES: Difficulty[] = ["einfach", "mittel", "schwer"];

const RATING_OPTIONS = [
  { value: "1", label: "1+ Sterne" },
  { value: "2", label: "2+ Sterne" },
  { value: "3", label: "3+ Sterne" },
  { value: "4", label: "4+ Sterne" },
];

const SORT_OPTIONS = [
  { value: "created_at_desc", label: "Neueste zuerst" },
  { value: "created_at_asc", label: "Älteste zuerst" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "rating_desc", label: "Beste Bewertung" },
];

export default function RecipesPage() {
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [minRating, setMinRating] = useState<number | "">("");
  const [sortBy, setSortBy] = useState("created_at_desc");
  const [tagsExpanded, setTagsExpanded] = useState(false);

  const MAX_COLLAPSED_TAGS = 8;

  const deferredSearch = useDeferredValue(search);

  const { data: availableTags = [] } = useQuery({
    queryKey: ["recipe-tags"],
    queryFn: () => recipesApi.tags(),
    staleTime: 5 * 60_000,
  });

  const { data: allRecipes } = useQuery({
    queryKey: ["recipes-total"],
    queryFn: () => recipesApi.list(),
    staleTime: 60_000,
  });

  const { data: recipes, isLoading } = useQuery({
    queryKey: ["recipes", deferredSearch, difficulty, activeTags, minRating, sortBy],
    queryFn: () =>
      recipesApi.list({
        search: deferredSearch || undefined,
        difficulty: difficulty || undefined,
        tags: activeTags.length ? activeTags : undefined,
        min_rating: minRating || undefined,
        sort_by: sortBy,
      }),
    staleTime: 30_000,
  });

  function toggleTag(tag: string) {
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function clearFilters() {
    setSearch("");
    setDifficulty("");
    setActiveTags([]);
    setMinRating("");
  }

  const hasFilters = search || difficulty || activeTags.length > 0 || minRating !== "";

  return (
    <div className="max-w-2xl lg:max-w-5xl xl:max-w-7xl mx-auto px-4 py-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold">Rezepte</h1>
          {allRecipes !== undefined && (
            <span className="text-sm text-muted-foreground">
              {hasFilters && recipes !== undefined
                ? `${recipes.length} von ${allRecipes.length}`
                : allRecipes.length}{" "}
              Rezepte
            </span>
          )}
        </div>
        <Link href="/recipes/new">
          <Button size="sm" className="gap-1.5">
            <Plus className="h-4 w-4" />
            Neu
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        {/* Row 1: search + difficulty */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Rezept suchen…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select
            value={difficulty}
            onValueChange={(v) => setDifficulty(v === "alle" ? "" : (v as Difficulty))}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Schwierigkeit" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle</SelectItem>
              {DIFFICULTIES.map((d) => (
                <SelectItem key={d} value={d}>
                  {DIFFICULTY_LABELS[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Row 2: rating + sort */}
        <div className="flex gap-2">
          <Select
            value={minRating === "" ? "alle" : String(minRating)}
            onValueChange={(v) => setMinRating(v === "alle" ? "" : Number(v))}
          >
            <SelectTrigger className="flex-1 sm:flex-none sm:w-44">
              <Star className="h-3.5 w-3.5 shrink-0" />
              <SelectValue placeholder="Bewertung" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle Bewertungen</SelectItem>
              {RATING_OPTIONS.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="flex-1 sm:flex-none sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Tag chips */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(tagsExpanded ? availableTags : availableTags.slice(0, MAX_COLLAPSED_TAGS)).map((tag) => (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                className="focus:outline-none"
              >
                <Badge
                  variant={activeTags.includes(tag) ? "default" : "outline"}
                  className="cursor-pointer text-xs"
                >
                  {tag}
                </Badge>
              </button>
            ))}
            {availableTags.length > MAX_COLLAPSED_TAGS && (
              <button
                onClick={() => setTagsExpanded((v) => !v)}
                className="flex items-center gap-0.5 px-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors focus:outline-none"
              >
                {tagsExpanded ? (
                  <>
                    <ChevronUp className="h-3 w-3" />
                    Weniger
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" />
                    {availableTags.length - MAX_COLLAPSED_TAGS} mehr
                  </>
                )}
              </button>
            )}
            {hasFilters && (
              <button onClick={clearFilters} className="focus:outline-none">
                <Badge
                  variant="secondary"
                  className="cursor-pointer text-xs gap-1"
                >
                  <X className="h-3 w-3" />
                  Zurücksetzen
                </Badge>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : recipes?.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <BookOpen className="h-12 w-12 text-muted-foreground" />
          <div>
            <p className="font-medium text-muted-foreground">
              {hasFilters ? "Keine Rezepte gefunden." : "Noch keine Rezepte vorhanden."}
            </p>
            {!hasFilters && (
              <p className="text-sm text-muted-foreground mt-1">
                Erstelle dein erstes Rezept.
              </p>
            )}
          </div>
          {!hasFilters && (
            <Link href="/recipes/new">
              <Button>Rezept erstellen</Button>
            </Link>
          )}
          {hasFilters && (
            <Button variant="outline" onClick={clearFilters}>
              Filter zurücksetzen
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {(recipes ?? []).map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      )}

      {/* Mobile FAB */}
      <div className="fixed bottom-[calc(var(--bottom-nav-h)+1rem)] right-4 sm:hidden">
        <Link href="/recipes/new">
          <Button size="icon" className="h-14 w-14 rounded-full shadow-lg">
            <Plus className="h-6 w-6" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
