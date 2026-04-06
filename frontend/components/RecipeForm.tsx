"use client";

import { useEffect, useId, useState } from "react";
import { useForm, useFieldArray, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { GripVertical, Plus, Trash2, Loader2, ImagePlus, Link2, X } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { TagPicker } from "@/components/TagPicker";
import { IngredientRow, type IngredientRowValue } from "@/components/IngredientRow";
import {
  ingredientsApi,
  recipesApi,
  recipeImageUrl,
  type Recipe,
  type RecipeCreate,
  type RecipeUpdate,
  DIFFICULTY_LABELS,
} from "@/lib/api";
import { cn } from "@/lib/utils";

// ─── Schema ──────────────────────────────────────────────────────────────────

const schema = z.object({
  name: z.string().min(1, "Pflichtfeld"),
  description: z.string().optional(),
  servings: z.coerce.number().int().min(1).default(4),
  prep_time_minutes: z.coerce.number().int().min(0).optional().or(z.literal("")),
  cook_time_minutes: z.coerce.number().int().min(0).optional().or(z.literal("")),
  difficulty: z.enum(["einfach", "mittel", "schwer"]).default("mittel"),
  source: z.string().optional(),
  tags: z.array(z.string()).default([]),
  instructions: z.array(z.object({ value: z.string() })).default([]),
  ingredients: z
    .array(
      z.object({
        ingredient_name: z.string(),
        amount: z.string(),
        unit: z.string(),
        notes: z.string(),
      })
    )
    .default([]),
});

type FormValues = z.infer<typeof schema>;

// ─── Sortable Step ───────────────────────────────────────────────────────────

function SortableStep({
  id,
  index,
  value,
  onChange,
  onRemove,
}: {
  id: string;
  index: number;
  value: string;
  onChange: (v: string) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-start gap-2",
        isDragging && "opacity-50 z-50"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="mt-2.5 touch-none text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="mt-2.5 text-sm font-medium text-muted-foreground w-5 shrink-0">
        {index + 1}.
      </span>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Schritt ${index + 1}…`}
        className="min-h-16 resize-none flex-1"
        rows={2}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onRemove}
        className="mt-1 shrink-0 text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ─── RecipeForm ───────────────────────────────────────────────────────────────

interface RecipeFormProps {
  recipe?: Recipe;
  onSuccess: (r: Recipe) => void;
}

export function RecipeForm({ recipe, onSuccess }: RecipeFormProps) {
  const formId = useId();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [imageMode, setImageMode] = useState<"file" | "url">("file");
  const [imagePreview, setImagePreview] = useState<string | undefined>(
    recipe ? recipeImageUrl(recipe) : undefined
  );
  const [removeImage, setRemoveImage] = useState(false);

  const { data: ingredients } = useQuery({
    queryKey: ["ingredients"],
    queryFn: ingredientsApi.list,
  });

  const ingredientSuggestions = (ingredients ?? []).map((i) => i.name);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const defaultValues: FormValues = recipe
    ? {
        name: recipe.name,
        description: recipe.description ?? "",
        servings: recipe.servings,
        prep_time_minutes: recipe.prep_time_minutes ?? ("" as unknown as number),
        cook_time_minutes: recipe.cook_time_minutes ?? ("" as unknown as number),
        difficulty: recipe.difficulty,
        source: recipe.source ?? "",
        tags: recipe.tags,
        instructions: recipe.instructions.map((v) => ({ value: v })),
        ingredients: recipe.ingredients.map((i) => ({
          ingredient_name: i.ingredient_name,
          amount: i.amount != null ? String(i.amount) : "",
          unit: i.unit ?? "",
          notes: i.notes ?? "",
        })),
      }
    : {
        name: "",
        description: "",
        servings: 4,
        prep_time_minutes: "" as unknown as number,
        cook_time_minutes: "" as unknown as number,
        difficulty: "mittel",
        source: "",
        tags: [],
        instructions: [{ value: "" }],
        ingredients: [],
      };

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues,
  });

  const {
    fields: instructionFields,
    append: appendInstruction,
    remove: removeInstruction,
    move: moveInstruction,
  } = useFieldArray({ control, name: "instructions" });

  const {
    fields: ingredientFields,
    append: appendIngredient,
    remove: removeIngredient,
  } = useFieldArray({ control, name: "ingredients" });

  const tags = watch("tags");
  const ingredientValues = watch("ingredients");
  const instructionValues = watch("instructions");

  function handleInstructionDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = instructionFields.findIndex((f) => f.id === active.id);
      const newIndex = instructionFields.findIndex((f) => f.id === over.id);
      moveInstruction(oldIndex, newIndex);
    }
  }

  async function onSubmit(values: FormValues) {
    setIsSubmitting(true);
    try {
      // Resolve ingredient IDs
      const resolvedIngredients: Array<{
        ingredient_id: string;
        amount?: number;
        unit?: string;
        notes?: string;
      }> = [];

      for (const row of values.ingredients) {
        if (!row.ingredient_name.trim()) continue;

        // Find existing ingredient by name (case-insensitive)
        let ing = (ingredients ?? []).find(
          (i) => i.name.toLowerCase() === row.ingredient_name.toLowerCase()
        );

        if (!ing) {
          // Create new ingredient
          ing = await ingredientsApi.create({
            name: row.ingredient_name.trim(),
            unit: row.unit.trim() || undefined,
          });
        }

        resolvedIngredients.push({
          ingredient_id: ing.id,
          amount: row.amount ? parseFloat(row.amount) : undefined,
          unit: row.unit.trim() || undefined,
          notes: row.notes.trim() || undefined,
        });
      }

      const payload: RecipeCreate | RecipeUpdate = {
        name: values.name,
        description: values.description || undefined,
        servings: values.servings,
        prep_time_minutes:
          values.prep_time_minutes !== "" ? (values.prep_time_minutes as number) : undefined,
        cook_time_minutes:
          values.cook_time_minutes !== "" ? (values.cook_time_minutes as number) : undefined,
        difficulty: values.difficulty,
        source: values.source || undefined,
        tags: values.tags,
        instructions: values.instructions.map((s) => s.value).filter(Boolean),
        ingredients: resolvedIngredients,
      };

      let result = recipe
        ? await recipesApi.update(recipe.id, payload as RecipeUpdate)
        : await recipesApi.create(payload as RecipeCreate);

      // Handle image upload/removal after recipe is saved
      if (removeImage && !imageFile && !imageUrl.trim()) {
        await recipesApi.deleteImage(result.id);
        result = { ...result, image_path: null };
      }
      if (imageFile) {
        result = await recipesApi.uploadImage(result.id, imageFile);
      } else if (imageUrl.trim()) {
        result = await recipesApi.uploadImageFromUrl(result.id, imageUrl.trim());
      }

      onSuccess(result);
    } catch (e) {
      throw e;
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {/* Basic info */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Name *</Label>
          <Input id="name" {...register("name")} placeholder="Rezeptname" />
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="description">Beschreibung</Label>
          <Textarea
            id="description"
            {...register("description")}
            placeholder="Kurze Beschreibung…"
            rows={2}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="servings">Portionen</Label>
            <Input id="servings" type="number" min={1} {...register("servings")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="prep">Vorbereitung (Min)</Label>
            <Input id="prep" type="number" min={0} {...register("prep_time_minutes")} placeholder="–" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cook">Kochzeit (Min)</Label>
            <Input id="cook" type="number" min={0} {...register("cook_time_minutes")} placeholder="–" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Schwierigkeit</Label>
            <Select
              defaultValue={defaultValues.difficulty}
              onValueChange={(v) => setValue("difficulty", v as "einfach" | "mittel" | "schwer")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["einfach", "mittel", "schwer"] as const).map((d) => (
                  <SelectItem key={d} value={d}>{DIFFICULTY_LABELS[d]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="source">Quelle / URL</Label>
          <Input id="source" {...register("source")} placeholder="https://…" />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Tags</Label>
          <TagPicker
            value={tags}
            onChange={(t) => setValue("tags", t)}
            suggestions={["vegetarisch", "vegan", "glutenfrei", "schnell", "meal-prep", "suppe", "salat", "pasta", "fleisch", "fisch"]}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Bild</Label>
          {imagePreview ? (
            <div className="relative w-full max-w-sm">
              <img
                src={imagePreview}
                alt="Vorschau"
                className="rounded-lg object-cover aspect-[3/2] w-full"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2 h-7 w-7"
                onClick={() => {
                  setImageFile(null);
                  setImageUrl("");
                  setImagePreview(undefined);
                  setRemoveImage(true);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Tab toggle */}
              <div className="flex gap-1 rounded-lg bg-muted p-1 self-start">
                <button
                  type="button"
                  onClick={() => setImageMode("file")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    imageMode === "file"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Datei
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode("url")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    imageMode === "url"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  URL
                </button>
              </div>

              {imageMode === "file" ? (
                <label className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/25 p-6 cursor-pointer hover:border-muted-foreground/50 transition-colors">
                  <ImagePlus className="h-8 w-8 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Bild auswählen</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setImageFile(file);
                        setImageUrl("");
                        setImagePreview(URL.createObjectURL(file));
                        setRemoveImage(false);
                      }
                    }}
                  />
                </label>
              ) : (
                <div className="flex gap-2">
                  <Input
                    type="url"
                    placeholder="https://example.com/bild.jpg"
                    value={imageUrl}
                    onChange={(e) => {
                      setImageUrl(e.target.value);
                      setImageFile(null);
                      setRemoveImage(false);
                    }}
                    className="flex-1"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <Separator />

      {/* Ingredients */}
      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Zutaten</h3>
        <div className="flex flex-col gap-2">
          {ingredientFields.map((field, i) => (
            <IngredientRow
              key={field.id}
              value={ingredientValues[i] ?? { ingredient_name: "", amount: "", unit: "", notes: "" }}
              onChange={(v: IngredientRowValue) => setValue(`ingredients.${i}`, v)}
              onRemove={() => removeIngredient(i)}
              suggestions={ingredientSuggestions}
            />
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start gap-2"
          onClick={() => appendIngredient({ ingredient_name: "", amount: "", unit: "", notes: "" })}
        >
          <Plus className="h-4 w-4" />
          Zutat hinzufügen
        </Button>
      </section>

      <Separator />

      {/* Instructions */}
      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Zubereitung</h3>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleInstructionDragEnd}
        >
          <SortableContext
            items={instructionFields.map((f) => f.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col gap-2">
              {instructionFields.map((field, i) => (
                <SortableStep
                  key={field.id}
                  id={field.id}
                  index={i}
                  value={instructionValues[i]?.value ?? ""}
                  onChange={(v) => setValue(`instructions.${i}.value`, v)}
                  onRemove={() => removeInstruction(i)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start gap-2"
          onClick={() => appendInstruction({ value: "" })}
        >
          <Plus className="h-4 w-4" />
          Schritt hinzufügen
        </Button>
      </section>

      <Separator />

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting} className="min-w-32">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Speichern…
            </>
          ) : (
            recipe ? "Speichern" : "Rezept erstellen"
          )}
        </Button>
      </div>
    </form>
  );
}
