"use client";

import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export interface IngredientRowValue {
  ingredient_name: string;
  amount: string;
  unit: string;
  notes: string;
}

interface IngredientRowProps {
  value: IngredientRowValue;
  onChange: (v: IngredientRowValue) => void;
  onRemove: () => void;
  suggestions?: string[];
}

export function IngredientRow({ value, onChange, onRemove, suggestions = [] }: IngredientRowProps) {
  function set(field: keyof IngredientRowValue, val: string) {
    onChange({ ...value, [field]: val });
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-[3] min-w-0">
        <Input
          value={value.ingredient_name}
          onChange={(e) => set("ingredient_name", e.target.value)}
          placeholder="Zutat"
          list="ingredient-suggestions"
          className="w-full"
        />
        {suggestions.length > 0 && (
          <datalist id="ingredient-suggestions">
            {suggestions.map((s) => <option key={s} value={s} />)}
          </datalist>
        )}
      </div>
      <Input
        value={value.amount}
        onChange={(e) => set("amount", e.target.value)}
        placeholder="Menge"
        type="number"
        min="0"
        step="any"
        className="flex-1 min-w-0 w-20"
      />
      <Input
        value={value.unit}
        onChange={(e) => set("unit", e.target.value)}
        placeholder="Einheit"
        className="flex-1 min-w-0 w-20"
      />
      <Input
        value={value.notes}
        onChange={(e) => set("notes", e.target.value)}
        placeholder="Notiz"
        className="flex-[2] min-w-0 hidden sm:block"
      />
      <Button type="button" variant="ghost" size="icon" onClick={onRemove} className="shrink-0 text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}
