"use client";

import Link from "next/link";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {format, parseISO} from "date-fns";
import {de} from "date-fns/locale";
import {ListChecks, Loader2, Plus, Power, Trash2} from "lucide-react";
import {useState} from "react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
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
    const [name, setName] = useState("");
    const [servings, setServings] = useState("2");
    const [notes, setNotes] = useState("");

    const qc = useQueryClient();
    const {mutate, isPending} = useMutation({
        mutationFn: (data: MealPlanCreate) => mealPlansApi.create(data),
        onSuccess: (plan) => {
            qc.invalidateQueries({queryKey: ["meal-plans"]});
            qc.invalidateQueries({queryKey: ["meal-plan-current"]});
            toast.success("Plan erstellt");
            setName("");
            setServings("2");
            setNotes("");
            onClose();
            onCreated(plan.id);
        },
        onError: (e) => toast.error(e.message),
    });

    function submit() {
        mutate({
            name: name.trim() || undefined,
            servings: parseInt(servings) || 2,
            notes: notes.trim() || undefined,
        });
    }

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Neuer Plan</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 py-2">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="plan-name">Name</Label>
                        <Input
                            id="plan-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="z. B. Schnelle Wochenküche"
                            onKeyDown={(e) => e.key === "Enter" && submit()}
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

    const {mutate: toggleActive} = useMutation({
        mutationFn: ({id, is_active}: {id: string; is_active: boolean}) =>
            mealPlansApi.update(id, {is_active}),
        onSuccess: (plan) => {
            qc.invalidateQueries({queryKey: ["meal-plans"]});
            qc.invalidateQueries({queryKey: ["meal-plan-current"]});
            toast.success(plan.is_active ? "Plan aktiviert" : "Plan deaktiviert");
        },
        onError: (e) => toast.error(e.message),
    });

    function handleDelete(id: string, e: React.MouseEvent) {
        e.preventDefault();
        if (confirm("Plan wirklich löschen?")) deletePlan(id);
    }

    function handleToggleActive(id: string, currentActive: boolean, e: React.MouseEvent) {
        e.preventDefault();
        toggleActive({id, is_active: !currentActive});
    }

    function getPlanLabel(plan: {name?: string; week_start?: string; created_at: string}) {
        if (plan.name) return plan.name;
        if (plan.week_start) return format(parseISO(plan.week_start), "'KW' w – d. MMMM yyyy", {locale: de});
        return format(parseISO(plan.created_at), "d. MMMM yyyy", {locale: de});
    }

    return (
        <div className="max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-4 py-6 flex flex-col gap-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold">Pläne</h1>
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
                    <ListChecks className="h-12 w-12 text-muted-foreground"/>
                    <p className="text-muted-foreground">Noch keine Pläne vorhanden.</p>
                    <Button onClick={() => setShowNew(true)}>Plan erstellen</Button>
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    {(plans ?? []).map((plan) => {
                        const label = getPlanLabel(plan);
                        const mealCount = plan.entries.length;
                        const cookedCount = plan.entries.filter(e => e.status === "cooked").length;

                        return (
                            <Link key={plan.id} href={`/plan/${plan.id}`}>
                                <Card className={`hover:shadow-md transition-shadow ${plan.is_active ? "border-primary/50" : ""}`}>
                                    <CardContent className="p-4 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <ListChecks className={`h-5 w-5 shrink-0 ${plan.is_active ? "text-primary" : "text-muted-foreground"}`}/>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-medium text-sm truncate">{label}</p>
                                                    {plan.is_active && (
                                                        <Badge variant="default" className="text-xs shrink-0">Aktiv</Badge>
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    {cookedCount}/{mealCount} {mealCount === 1 ? "Mahlzeit" : "Mahlzeiten"} · {plan.servings} Portionen
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className={`text-muted-foreground ${plan.is_active ? "hover:text-primary" : "hover:text-foreground"}`}
                                                onClick={(e) => handleToggleActive(plan.id, plan.is_active, e)}
                                                title={plan.is_active ? "Deaktivieren" : "Aktivieren"}
                                            >
                                                <Power className="h-4 w-4"/>
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="text-muted-foreground hover:text-destructive"
                                                onClick={(e) => handleDelete(plan.id, e)}
                                            >
                                                <Trash2 className="h-4 w-4"/>
                                            </Button>
                                        </div>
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
