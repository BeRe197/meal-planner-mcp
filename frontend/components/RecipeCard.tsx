import Link from "next/link";
import { Clock, ChefHat, Calendar } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StarRating } from "@/components/StarRating";
import { type Recipe, totalTime, formatTime, DIFFICULTY_LABELS, recipeImageUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

interface RecipeCardProps {
  recipe: Recipe;
  className?: string;
}

export function RecipeCard({ recipe, className }: RecipeCardProps) {
  const time = totalTime(recipe);
  const imageUrl = recipeImageUrl(recipe);

  return (
    <Link href={`/recipes/${recipe.id}`}>
      <Card className={cn("h-full overflow-hidden hover:shadow-md transition-shadow flex flex-col", className)}>
        {imageUrl && (
          <img
            src={imageUrl}
            alt={recipe.name}
            loading="lazy"
            className="w-full aspect-[3/2] object-cover"
          />
        )}
        <CardContent className="p-4 flex flex-col gap-2 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-sm leading-snug line-clamp-2 flex-1">
              {recipe.name}
            </h3>
            <Badge variant="outline" className="shrink-0 text-xs">
              {DIFFICULTY_LABELS[recipe.difficulty]}
            </Badge>
          </div>

          {recipe.description && (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {recipe.description}
            </p>
          )}

          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-auto pt-2 flex-wrap">
            {time && (
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatTime(time)}
              </span>
            )}
            <span className="flex items-center gap-1">
              <ChefHat className="h-3.5 w-3.5" />
              {recipe.servings} P.
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {new Date(recipe.created_at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })}
            </span>
          </div>

          {recipe.avg_rating !== undefined && recipe.avg_rating > 0 && (
            <div className="flex items-center gap-1.5">
              <StarRating value={Math.round(recipe.avg_rating)} size="sm" />
              <span className="text-xs text-muted-foreground">
                ({recipe.rating_count})
              </span>
            </div>
          )}

          {recipe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {recipe.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="secondary" className="text-xs px-1.5 py-0">
                  {tag}
                </Badge>
              ))}
              {recipe.tags.length > 3 && (
                <span className="text-xs text-muted-foreground">+{recipe.tags.length - 3}</span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
