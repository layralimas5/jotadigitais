import { Store } from "lucide-react";
import { cn } from "@/ui/lib/cn";
import type { StorefrontStatus, StorefrontTone } from "./storefront-status";

const ICON_CLASS: Record<StorefrontTone, string> = {
  on: "text-emerald-300",
  partial: "text-amber-200",
  off: "text-pink",
};

interface StorefrontSummaryProps {
  status: StorefrontStatus;
  className?: string;
}

/** O estado da vitrine numa linha: ligada, ligada em parte (e o que ficou fora) ou desligada. */
export function StorefrontSummary({ status, className }: StorefrontSummaryProps) {
  return (
    <p className={cn("flex items-start gap-3 text-sm text-fog", className)}>
      <Store aria-hidden className={cn("mt-0.5 size-5 shrink-0", ICON_CLASS[status.tone])} />
      <span className="min-w-0">
        <strong className="font-semibold text-white">{status.headline}</strong>
        <span aria-hidden className="px-1.5 text-mist">
          ·
        </span>
        <span className="sr-only">, </span>
        {status.detail}
      </span>
    </p>
  );
}
