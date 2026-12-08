import { ShieldCheck } from "lucide-react";
import { useFillTokens, useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";

/** Card de segurança do topo da vitrine: por que dá para comprar tranquilo. Textos da aba Site. */
export function SecurityCard({ className }: { className?: string }) {
  const { securityTitle, securityText } = useSiteContent().catalogPage;
  const fill = useFillTokens();
  return (
    <div
      className={cn(
        "flex items-start gap-3.5 rounded-2xl border border-electric/25 bg-gradient-to-br from-electric/[0.12] via-surface/80 to-surface/80 p-4",
        "shadow-[0_24px_70px_-42px_rgb(39_153_255/0.8)] sm:p-5 lg:flex-col lg:gap-4 lg:rounded-3xl lg:p-7",
        className,
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-electric/30 bg-ink text-electric lg:size-12 lg:rounded-2xl">
        <ShieldCheck aria-hidden className="size-5 lg:size-6" />
      </span>
      <div className="min-w-0">
        <p {...editable("catalogPage.securityTitle")} className="font-display text-[0.95rem] leading-snug font-semibold text-white sm:text-base lg:text-lg">
          {fill(securityTitle)}
        </p>
        <p {...editable("catalogPage.securityText")} className="mt-1 text-sm leading-relaxed text-pretty text-fog/85 lg:mt-2">
          {fill(securityText)}
        </p>
      </div>
    </div>
  );
}
