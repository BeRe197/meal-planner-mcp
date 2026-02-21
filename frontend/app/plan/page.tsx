"use client";

import Link from "next/link";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {format, format as formatDate, parseISO} from "date-fns";
import {de} from "date-fns/locale";
import {CalendarDays, Loader2, Plus, Trash2} from "lucide-react";
import {useState} from "react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Card, CardContent} from "@/components/ui/card";
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {type MealPlanCreate, mealPlansApi} from "@/lib/api";

// ─── New Plan Dialog ──────────────────────────────────────────────────────────

function NewPlanDialog({
                           open,
                           onClose,
                           onCreated,
                       }: {
    open: boolean;
    onClose: () => void;
    onCreated: (id: string) => void;
}) {
    const [weekStart, setWeekStart] = useState(
        () => formatDate(new Date(), "yyyy-MM-dd")
    );
    const [servings, setServings] = useState("2");
    const [notes, setNotes] = useState("");

    const qc = useQueryClient();
    const {mutate, isPending} = useMutation({
        mutationFn: (data: MealPlanCreate) => mealPlansApi.create(data),
        onSuccess: (plan) => {
            qc.invalidateQueries({queryKey: ["meal-plans"]});
            qc.invalidateQueries({queryKey: ["meal-plan-current"]});
            toast.success("Plan erstellt");
            onClose();
            onCreated(plan.id);
        },
        onError: (e) => toast.error(e.message),
    });

    function submit() {
        mutate({
            week_start: weekStart,
            servings: parseInt(servings) || 4,
            notes: notes.trim() || undefined,
        });
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Neuer Wochenplan</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 py-2">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="week-start">Wochenstart</Label>
                        <Input
                            id="week-start"
                            type="date"
                            value={weekStart}
                            onChange={(e) => setWeekStart(e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="servings">Portionen</Label>
                        <Input
                            id="servings"
                            type="number"
                            min={1}
                            value={servings}
                            onChange={(e) => setServings(e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="notes">Notizen</Label>
                        <Input
                            id="notes"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Optionale Notizen…"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} disabled={isPending}>
                        Abbrechen
                    </Button>
                    <Button onClick={submit} disabled={isPending}>
                        {isPending ? <Loader2 className="h-4 w-4 animate-spin"/> : "Erstellen"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PlanListPage() {
    const [showNew, setShowNew] = useState(false);
    const qc = useQueryClient();

    const {data: plans, isLoading} = useQuery({
        queryKey: ["meal-plans"],
        queryFn: mealPlansApi.list,
    });

    const {mutate: deletePlan} = useMutation({
        mutationFn: mealPlansApi.delete,
        onSuccess: () => {
            qc.invalidateQueries({queryKey: ["meal-plans"]});
            qc.invalidateQueries({queryKey: ["meal-plan-current"]});
            toast.success("Plan gelöscht");
        },
        onError: (e) => toast.error(e.message),
    });

    function handleDelete(id: string, e: React.MouseEvent) {
        e.preventDefault();
        if (confirm("Plan wirklich löschen?")) deletePlan(id);
    }

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold">Wochenpläne</h1>
                <Button size="sm" className="gap-1.5" onClick={() => setShowNew(true)}>
                    <Plus className="h-4 w-4"/>
                    Neu
                </Button>
            </div>

            {isLoading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground"/>
                </div>
            ) : plans?.length === 0 ? (
                <div className="flex flex-col items-center gap-4 py-16 text-center">
                    <CalendarDays className="h-12 w-12 text-muted-foreground"/>
                    <p className="text-muted-foreground">Noch keine Wochenpläne vorhanden.</p>
                    <Button onClick={() => setShowNew(true)}>Plan erstellen</Button>
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    {(plans ?? []).map((plan) => {
                        const weekStart = parseISO(plan.week_start);
                        const label = format(weekStart, "'KW' w – d. MMMM yyyy", {locale: de});
                        const mealCount = plan.entries.length;

                        return (
                            <Link key={plan.id} href={`/plan/${plan.id}`}>
                                <Card className="hover:shadow-md transition-shadow">
                                    <CardContent className="p-4 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <CalendarDays className="h-5 w-5 text-primary shrink-0"/>
                                            <div className="min-w-0">
                                                <p className="font-medium text-sm truncate">{label}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {mealCount} {mealCount === 1 ? "Mahlzeit" : "Mahlzeiten"} · {plan.servings} Portionen
                                                </p>
                                            </div>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="shrink-0 text-muted-foreground hover:text-destructive"
                                            onClick={(e) => handleDelete(plan.id, e)}
                                        >
                                            <Trash2 className="h-4 w-4"/>
                                        </Button>
                                    </CardContent>
                                </Card>
                            </Link>
                        );
                    })}
                </div>
            )}

            <NewPlanDialog
                open={showNew}
                onClose={() => setShowNew(false)}
                onCreated={() => setShowNew(false)}
            />
        </div>
    );
}
