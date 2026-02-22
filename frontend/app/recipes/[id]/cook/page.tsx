"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { ArrowLeft, ArrowRight, ChefHat, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { recipesApi, formatTime, totalTime } from "@/lib/api";

// ─── WakeLock hook ────────────────────────────────────────────────────────────

function useWakeLock(active: boolean) {
  const lockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;

    let released = false;

    navigator.wakeLock.request("screen").then((lock) => {
      if (released) {
        lock.release();
      } else {
        lockRef.current = lock;
      }
    });

    return () => {
      released = true;
      lockRef.current?.release();
      lockRef.current = null;
    };
  }, [active]);
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CookModePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  // step === -1 means "ingredients overview", 0+ means step index
  const [step, setStep] = useState(-1);

  // Switch to dark mode while cooking — easier on the eyes.
  // Remove this effect if you prefer to keep the user's chosen theme.
  useEffect(() => {
    const previousTheme = theme;
    setTheme("dark");
    return () => setTheme(previousTheme ?? "system");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: recipe, isLoading } = useQuery({
    queryKey: ["recipe", id],
    queryFn: () => recipesApi.get(id),
  });

  const steps = recipe?.instructions ?? [];
  const inSteps = step >= 0;

  useWakeLock(inSteps);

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

  // ── Ingredient overview ──────────────────────────────────────────────────

  if (!inSteps) {
    return (
      <div className="min-h-[100dvh] flex flex-col">
        <div className="max-w-2xl mx-auto w-full px-4 py-6 flex flex-col gap-6 flex-1">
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
              <h1 className="text-xl font-bold truncate">{recipe.name}</h1>
              <p className="text-xs text-muted-foreground">
                {recipe.servings} Portionen
                {total != null ? ` · ${formatTime(total)}` : ""}
              </p>
            </div>
          </div>

          {/* Ingredients */}
          <section className="flex flex-col gap-3 flex-1">
            <h2 className="font-semibold text-lg">Zutaten</h2>
            {recipe.ingredients.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Keine Zutaten angegeben.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {recipe.ingredients.map((ing) => (
                  <li
                    key={ing.id}
                    className="flex items-baseline gap-3 py-1 border-b border-border last:border-0"
                  >
                    <span className="text-muted-foreground w-24 shrink-0 text-right text-sm">
                      {ing.amount != null ? ing.amount : ""}
                      {ing.unit ? ` ${ing.unit}` : ""}
                    </span>
                    <span className="font-medium text-sm">
                      {ing.ingredient_name}
                    </span>
                    {ing.notes && (
                      <span className="text-muted-foreground text-xs">
                        ({ing.notes})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Start button */}
          {steps.length > 0 && (
            <Button
              size="lg"
              className="gap-2 w-full"
              onClick={() => setStep(0)}
            >
              <ChefHat className="h-5 w-5" />
              Los geht&apos;s!
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ── Step-by-step view ────────────────────────────────────────────────────

  const currentStep = steps[step];
  const isFirst = step === 0;
  const isLast = step === steps.length - 1;
  const progress = ((step + 1) / steps.length) * 100;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Top bar */}
      <div className="max-w-2xl mx-auto w-full px-4 pt-6 flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setStep(-1)}
          className="-ml-2"
          title="Zurück zur Übersicht"
        >
          <X className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground truncate">{recipe.name}</p>
          <p className="text-sm font-medium">
            Schritt {step + 1} von {steps.length}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="max-w-2xl mx-auto w-full px-4 pt-3">
        <Progress value={progress} className="h-1.5" />
      </div>

      {/* Step content */}
      <div className="flex-1 max-w-2xl mx-auto w-full px-4 flex items-center py-8">
        <div className="flex flex-col gap-6 w-full">
          <div className="flex items-start gap-4">
            <span className="flex-shrink-0 h-10 w-10 rounded-full bg-primary text-primary-foreground font-bold text-lg flex items-center justify-center">
              {step + 1}
            </span>
            <p className="text-xl leading-relaxed pt-1.5">{currentStep}</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="max-w-2xl mx-auto w-full px-4 pb-[calc(var(--bottom-nav-h)+1.5rem)] flex items-center gap-3">
        <Button
          variant="outline"
          size="lg"
          className="flex-1 gap-2"
          onClick={() => setStep((s) => s - 1)}
          disabled={isFirst}
        >
          <ArrowLeft className="h-4 w-4" />
          Zurück
        </Button>

        {isLast ? (
          <Button
            size="lg"
            className="flex-1 gap-2"
            onClick={() => router.push(`/recipes/${id}`)}
          >
            Fertig!
          </Button>
        ) : (
          <Button
            size="lg"
            className="flex-1 gap-2"
            onClick={() => setStep((s) => s + 1)}
          >
            Weiter
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
