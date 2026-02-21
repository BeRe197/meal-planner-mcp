"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RecipeForm } from "@/components/RecipeForm";
import { type Recipe } from "@/lib/api";

export default function NewRecipePage() {
  const router = useRouter();

  function handleSuccess(recipe: Recipe) {
    toast.success("Rezept erstellt");
    router.push(`/recipes/${recipe.id}`);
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
        <h1 className="text-xl font-bold">Neues Rezept</h1>
      </div>

      <RecipeForm onSuccess={handleSuccess} />
    </div>
  );
}
