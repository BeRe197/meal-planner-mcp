import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { type MealPlanEntrySimple, MEAL_LABELS, type DayOfWeek } from "@/lib/api";

interface MealPlanCardProps {
  day: DayOfWeek;
  label: string;
  entries: MealPlanEntrySimple[];
  planId: string;
}

export function MealPlanCard({ day, label, entries, planId }: MealPlanCardProps) {
  const meals: Array<{ type: keyof typeof MEAL_LABELS; entry?: MealPlanEntrySimple }> = [
    { type: "frühstück", entry: entries.find((e) => e.meal_type === "frühstück") },
    { type: "mittagessen", entry: entries.find((e) => e.meal_type === "mittagessen") },
    { type: "abendessen", entry: entries.find((e) => e.meal_type === "abendessen") },
  ];

  return (
    <Card className="h-full">
      <CardHeader className="pb-2 px-3 pt-3">
        <CardTitle className="text-sm font-semibold">{label}</CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 flex flex-col gap-2">
        {meals.map(({ type, entry }) => (
          <div key={type} className="flex flex-col gap-0.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
              {MEAL_LABELS[type]}
            </span>
            {entry ? (
              <Link href={`/recipes/${entry.recipe_id}`} className="group">
                <span className="text-xs leading-snug group-hover:text-primary transition-colors line-clamp-2">
                  {entry.recipe_name}
                </span>
              </Link>
            ) : (
              <Link href={`/plan/${planId}`}>
                <span className="text-xs text-muted-foreground/60 italic">— leer —</span>
              </Link>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
