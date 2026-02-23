"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, Check, ShoppingCart, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { mealPlansApi } from "@/lib/api";
import { useIsMobile } from "@/hooks/useIsMobile";

interface ShoppingListModalProps {
  planId: string;
  open: boolean;
  onClose: () => void;
}

function ShoppingListContent({ planId }: { planId: string }) {
  const [copied, setCopied] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["shopping-list", planId],
    queryFn: () => mealPlansApi.getShoppingList(planId),
  });

  async function copyText() {
    try {
      const text = await mealPlansApi.getShoppingListText(planId);
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("In Zwischenablage kopiert");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Kopieren fehlgeschlagen");
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const items = data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Button variant="outline" size="sm" className="self-end gap-2" onClick={copyText}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? "Kopiert!" : "Kopieren"}
      </Button>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((item, i) => (
          <li key={i} className="py-2.5 flex items-start justify-between gap-4">
            <div className="flex flex-col">
              <span className="font-medium text-sm">{item.ingredient}</span>
              <span className="text-xs text-muted-foreground">
                {item.recipes.join(", ")}
              </span>
            </div>
            {(item.amount || item.unit) && (
              <span className="text-sm text-right whitespace-nowrap shrink-0">
                {item.amount ? `${item.amount} ` : ""}{item.unit ?? ""}
              </span>
            )}
          </li>
        ))}
        {items.length === 0 && (
          <li className="py-8 text-center text-muted-foreground text-sm">
            Keine Zutaten gefunden
          </li>
        )}
      </ul>
    </div>
  );
}

export function ShoppingListModal({ planId, open, onClose }: ShoppingListModalProps) {
  const isMobile = useIsMobile();

  const title = (
    <div className="flex items-center gap-2">
      <ShoppingCart className="h-5 w-5 text-primary" />
      Einkaufsliste
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[85vh] flex flex-col overflow-hidden">
          <SheetHeader className="mb-4 shrink-0">
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto">
            <ShoppingListContent planId={planId} />
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md flex flex-col max-h-[85vh]">
        <DialogHeader className="shrink-0">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto">
          <ShoppingListContent planId={planId} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
