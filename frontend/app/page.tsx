"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, ChefHat, Loader2, Plus, Star } from "lucide-react";
import { addDays, format, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StarRating } from "@/components/StarRating";
import { mealPlansApi, ratingsApi, recipeImageUrl, imagePathUrl } from "@/lib/api";

// ─── Current week helper ──────────────────────────────────────────────────────

function getWeekRange(): string {
    const today = new Date();
    const mon = startOfWeek(today, { weekStartsOn: 1 });
    const sun = addDays(mon, 6);
    return `${format(mon, "d. MMM", { locale: de })} – ${format(sun, "d. MMM yyyy", { locale: de })}`;
}

// ─── Plan progress widget ─────────────────────────────────────────────────────

function PlanWidget({ planId }: { planId: string }) {
    const { data: plan } = useQuery({
        queryKey: ["meal-plan", planId],
        queryFn: () => mealPlansApi.get(planId),
    });

    const entries = plan?.entries ?? [];
    const total = entries.length;
    const cooked = entries.filter((e) => e.status === "cooked").length;
    const pct = total > 0 ? Math.round((cooked / total) * 100) : 0;
    const nextEntry = entries.find((e) => e.is_next);

    return (
        <section className="flex flex-col gap-4">
            {/* Progress */}
            {total > 0 && (
                <div className="flex flex-col gap-2">
                    <div className="flex justify-between text-sm">
                        <span className="font-medium">{cooked} / {total} gekocht</span>
                        <span className="text-muted-foreground">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                        />
                    </div>
                </div>
            )}

            {/* Next meal */}
            {nextEntry ? (
                <div className="flex flex-col gap-2">
                    <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                        Als nächstes
                    </h2>
                    <Card className="border-primary/40 bg-primary/5 overflow-hidden">
                        <CardContent className="p-0 flex items-center gap-0">
                            {recipeImageUrl(nextEntry.recipe) && (
                                <img
                                    src={recipeImageUrl(nextEntry.recipe)}
                                    alt={nextEntry.recipe.name}
                                    className="h-16 w-16 object-cover shrink-0"
                                />
                            )}
                            <div className="flex-1 min-w-0 px-4 py-3">
                                <Link
                                    href={`/recipes/${nextEntry.recipe_id}`}
                                    className="font-semibold text-sm hover:underline truncate block"
                                >
                                    {nextEntry.recipe.name}
                                </Link>
                            </div>
                            <Link href={`/recipes/${nextEntry.recipe_id}/cook`}>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="shrink-0 text-muted-foreground hover:text-primary"
                                    title="Kochmodus"
                                >
                                    <ChefHat className="h-4 w-4" />
                                </Button>
                            </Link>
                            <Link href={`/plan/${planId}`}>
                                <Button variant="outline" size="sm" className="mr-4">
                                    Plan
                                </Button>
                            </Link>
                        </CardContent>
                    </Card>
                </div>
            ) : total > 0 ? (
                <div className="text-sm text-muted-foreground text-center py-2">
                    Alle Mahlzeiten erledigt! 🎉
                </div>
            ) : (
                <div className="text-sm text-muted-foreground text-center py-2">
                    Noch keine Mahlzeiten im Plan.
                </div>
            )}

            <Link href={`/plan/${planId}`} className="text-sm text-primary font-medium text-center">
                Alle Mahlzeiten anzeigen →
            </Link>
        </section>
    );
}

// ─── Top rated ───────────────────────────────────────────────────────────────

function TopRatedSection() {
    const { data: summary } = useQuery({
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
                <Star className="h-3.5 w-3.5" />
                Beliebteste Rezepte
            </h2>
            <div className="flex flex-col gap-2">
                {top.map((item) => (
                    <Link key={item.recipe_id} href={`/recipes/${item.recipe_id}`}>
                        <Card className="hover:shadow-sm transition-shadow overflow-hidden">
                            <CardContent className="p-0 flex items-center gap-0">
                                {imagePathUrl(item.image_path) ? (
                                    <img
                                        src={imagePathUrl(item.image_path)}
                                        alt={item.recipe_name}
                                        loading="lazy"
                                        className="h-14 w-14 object-cover shrink-0"
                                    />
                                ) : (
                                    <div className="h-14 w-14 bg-muted flex items-center justify-center shrink-0">
                                        <ChefHat className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                )}
                                <div className="flex-1 min-w-0 px-3 py-2">
                                    <span className="font-medium text-sm truncate block">{item.recipe_name}</span>
                                    <div className="flex items-center gap-1.5">
                                        <StarRating value={Math.round(item.avg_score)} size="sm" />
                                        <span className="text-xs text-muted-foreground">
                                            ({item.rating_count})
                                        </span>
                                    </div>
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
    const { data: plan, isLoading, error } = useQuery({
        queryKey: ["meal-plan-current"],
        queryFn: mealPlansApi.getCurrent,
        retry: false,
    });

    return (
        <div className="max-w-2xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 py-6 flex flex-col gap-6 lg:gap-8">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Mahlzeit</h1>
                    <p className="text-sm text-muted-foreground">{getWeekRange()}</p>
                </div>
                <Link href="/recipes/new">
                    <Button size="sm" className="gap-1.5">
                        <Plus className="h-4 w-4" />
                        Rezept
                    </Button>
                </Link>
            </div>

            {/* Two-column layout on lg+ */}
            <div className="flex flex-col gap-8 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8">
                {/* Main column: current plan */}
                <div className="lg:col-span-2">
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : error || !plan ? (
                        <Card>
                            <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
                                <CalendarDays className="h-10 w-10 text-muted-foreground" />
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
                        <PlanWidget planId={plan.id} />
                    )}
                </div>

                {/* Sidebar: quick actions + top rated */}
                <div className="flex flex-col gap-8">
                    <section className="grid grid-cols-2 gap-3">
                        <Link href="/plan">
                            <Card className="hover:shadow-sm transition-shadow cursor-pointer">
                                <CardContent className="p-4 flex flex-col items-center gap-2 text-center">
                                    <CalendarDays className="h-6 w-6 text-primary" />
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
                                    <BookOpen className="h-6 w-6 text-primary" />
                                    <span className="font-medium text-sm">Rezepte</span>
                                    <span className="text-xs text-muted-foreground">
                                        Rezeptsammlung durchsuchen
                                    </span>
                                </CardContent>
                            </Card>
                        </Link>
                    </section>

                    <TopRatedSection />
                </div>
            </div>
        </div>
    );
}
