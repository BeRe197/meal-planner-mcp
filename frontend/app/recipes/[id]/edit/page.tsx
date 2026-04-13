"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RecipeForm } from "@/components/RecipeForm";
import { recipesApi, type Recipe } from "@/lib/api";

export default function EditRecipePage({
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

  function handleSuccess(updated: Recipe) {
    // Replace cached recipe data so detail page shows the new image immediately
    qc.setQueryData(["recipe", id], updated);
    qc.invalidateQueries({ queryKey: ["recipes"] });
    toast.success("Rezept gespeichert");
    router.replace(`/recipes/${updated.id}`);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="-ml-2"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-xl font-bold">Rezept bearbeiten</h1>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !recipe ? (
        <div>
          <p className="text-muted-foreground">Rezept nicht gefunden.</p>
          <Button variant="link" onClick={() => router.back()}>
            Zurück
          </Button>
        </div>
      ) : (
        <RecipeForm recipe={recipe} onSuccess={handleSuccess} />
      )}
    </div>
  );
}
