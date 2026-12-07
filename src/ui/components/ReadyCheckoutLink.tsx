import { UserCheck } from "lucide-react";
import { ButtonLink } from "@/ui/components/Button";
import { READY_CHECKOUT_PATH } from "@/ui/lib/ready-checkout";

/** Atalho para o cliente deixar os dados prontos antes da remessa, sem abrir o checkout de uma conta. */
export function ReadyCheckoutLink({ className, variant = "secondary" }: { className?: string; variant?: "primary" | "secondary" }) {
  return (
    <ButtonLink to={READY_CHECKOUT_PATH} variant={variant} className={className}>
      <UserCheck aria-hidden className="size-4" /> Deixar meus dados prontos
    </ButtonLink>
  );
}
