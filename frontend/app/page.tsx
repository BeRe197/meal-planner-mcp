"use client";

import Link from "next/link";
import {useQuery} from "@tanstack/react-query";
import {BookOpen, CalendarDays, Loader2, Plus, Star} from "lucide-react";
import {addDays, format, startOfWeek} from "date-fns";
import {de} from "date-fns/locale";
import {Button} from "@/components/ui/button";
import {Card, CardContent} from "@/components/ui/card";
import {StarRating} from "@/components/StarRating";
import {DAY_LABELS, type DayOfWeek, DAYS_ORDER, MEAL_LABELS, mealPlansApi, type MealType, ratingsApi,} from "@/lib/api";

// ─── Current week helper ──────────────────────────────────────────────────────

function getWeekRange(): string {
    const today = new Date();
    const mon = startOfWeek(today, {weekStartsOn: 1});
    const sun = addDays(mon, 6);
    return `${format(mon, "d. MMM", {locale: de})} – ${format(sun, "d. MMM yyyy", {locale: de})}`;
}

// ─── Today's meals ────────────────────────────────────────────────────────────

const TODAY_MAP: Record<number, DayOfWeek> = {
    1: "montag",
    2: "dienstag",
    3: "mittwoch",
    4: "donnerstag",
    5: "freitag",
    6: "samstag",
    0: "sonntag",
};

function TodaySection({planId}: { planId: string }) {
    const {data: plan} = useQuery({
        queryKey: ["meal-plan", planId],
        queryFn: () => mealPlansApi.get(planId),
    });

    const todayKey = TODAY_MAP[new Date().getDay()];
    const todayEntries = (plan?.entries ?? []).filter(
        (e) => e.day_of_week === todayKey
    );

    const MEAL_ORDER: MealType[] = ["frühstück", "mittagessen", "abendessen"];

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                Heute – {DAY_LABELS[todayKey]}
            </h2>
            {MEAL_ORDER.map((meal) => {
                const entry = todayEntries.find((e) => e.meal_type === meal);
                return (
                    <div key={meal} className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground w-20 shrink-0">
              {MEAL_LABELS[meal]}
            </span>
                        {entry ? (
                            <Link
                                href={`/recipes/${entry.recipe_id}`}
                                className="flex-1 font-medium text-sm hover:underline truncate"
                            >
                                {entry.recipe.name}
                            </Link>
                        ) : (
                            <span className="flex-1 text-sm text-muted-foreground italic">
                — leer —
              </span>
                        )}
                    </div>
                );
            })}
        </section>
    );
}

// ─── Weekly overview (mini) ───────────────────────────────────────────────────

function WeekOverview({planId}: { planId: string }) {
    const {data: plan} = useQuery({
        queryKey: ["meal-plan", planId],
        queryFn: () => mealPlansApi.get(planId),
    });

    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
                <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                    Diese Woche
                </h2>
                <Link href={`/plan/${planId}`} className="text-xs text-primary font-medium">
                    Details →
                </Link>
            </div>
            <div className="grid grid-cols-7 gap-1">
                {DAYS_ORDER.map((day) => {
                    const entries = (plan?.entries ?? []).filter((e) => e.day_of_week === day);
                    const hasEntries = entries.length > 0;
                    const isToday = TODAY_MAP[new Date().getDay()] === day;
                    return (
                        <Link key={day} href={`/plan/${planId}`}>
                            <div
                                className={`flex flex-col items-center gap-1 p-1 rounded-md ${
                                    isToday ? "bg-primary/10 ring-1 ring-primary" : ""
                                }`}
                            >
                <span className="text-xs font-medium text-muted-foreground">
                  {DAY_LABELS[day].slice(0, 2)}
                </span>
                                <div
                                    className={`h-2 w-2 rounded-full ${
                                        hasEntries ? "bg-primary" : "bg-muted"
                                    }`}
                                />
                            </div>
                        </Link>
                    );
                })}
            </div>
        </section>
    );
}

// ─── Top rated ───────────────────────────────────────────────────────────────

function TopRatedSection() {
    const {data: summary} = useQuery({
        queryKey: ["ratings-summary"],
        queryFn: ratingsApi.summary,
    });

    const top = (summary ?? [])
        .filter((r) => r.rating_count > 0)
        .sort((a, b) => b.avg_score - a.avg_score)
        .slice(0, 3);

    if (top.length === 0) return null;

    return (
        <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                <Star className="h-3.5 w-3.5"/>
                Beliebteste Rezepte
            </h2>
            <div className="flex flex-col gap-2">
                {top.map((item) => (
                    <Link key={item.recipe_id} href={`/recipes/${item.recipe_id}`}>
                        <Card className="hover:shadow-sm transition-shadow">
                            <CardContent className="p-3 flex items-center justify-between gap-3">
                                <span className="font-medium text-sm truncate">{item.recipe_name}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <StarRating value={Math.round(item.avg_score)} size="sm"/>
                                    <span className="text-xs text-muted-foreground">
                    ({item.rating_count})
                  </span>
                                </div>
                            </CardContent>
                        </Card>
                    </Link>
                ))}
            </div>
        </section>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
    const {data: plan, isLoading, error} = useQuery({
        queryKey: ["meal-plan-current"],
        queryFn: mealPlansApi.getCurrent,
        retry: false,
    });

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-8">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Mahlzeit</h1>
                    <p className="text-sm text-muted-foreground">{getWeekRange()}</p>
                </div>
                <Link href="/recipes/new">
                    <Button size="sm" className="gap-1.5">
                        <Plus className="h-4 w-4"/>
                        Rezept
                    </Button>
                </Link>
            </div>

            {/* Current plan content */}
            {isLoading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground"/>
                </div>
            ) : error || !plan ? (
                <Card>
                    <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
                        <CalendarDays className="h-10 w-10 text-muted-foreground"/>
                        <div>
                            <p className="font-medium">Noch kein Wochenplan</p>
                            <p className="text-sm text-muted-foreground mt-1">
                                Erstelle deinen ersten Mahlzeitenplan für diese Woche.
                            </p>
                        </div>
                        <Link href="/plan">
                            <Button>Plan erstellen</Button>
                        </Link>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <TodaySection planId={plan.id}/>
                    <WeekOverview planId={plan.id}/>
                </>
            )}

            {/* Quick actions */}
            <section className="grid grid-cols-2 gap-3">
                <Link href="/plan">
                    <Card className="hover:shadow-sm transition-shadow cursor-pointer">
                        <CardContent className="p-4 flex flex-col items-center gap-2 text-center">
                            <CalendarDays className="h-6 w-6 text-primary"/>
                            <span className="font-medium text-sm">Wochenpläne</span>
                            <span className="text-xs text-muted-foreground">
                Alle Pläne anzeigen
              </span>
                        </CardContent>
                    </Card>
                </Link>
                <Link href="/recipes">
                    <Card className="hover:shadow-sm transition-shadow cursor-pointer">
                        <CardContent className="p-4 flex flex-col items-center gap-2 text-center">
                            <BookOpen className="h-6 w-6 text-primary"/>
                            <span className="font-medium text-sm">Rezepte</span>
                            <span className="text-xs text-muted-foreground">
                Rezeptsammlung durchsuchen
              </span>
                        </CardContent>
                    </Card>
                </Link>
            </section>

            <TopRatedSection/>
        </div>
    );
}
