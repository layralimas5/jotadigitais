import { container } from "@/app/container";
import { loadAffiliateHome } from "@/application/affiliate-use-cases";
import type { AffiliateMe } from "@/domain/affiliate";
import { useAsync } from "@/ui/hooks/useAsync";
import { useAffiliateMe, useAffiliatePortal, useAffiliateSession } from "./session";

/** A home guarda a ficha (`me`): o que muda nela pelas ações do painel precisa estar na chave. */
const homeKeyOf = (me: AffiliateMe) =>
  ["affiliate-home", me.id, me.status, me.payoutRequestedAt, me.coupon?.code, me.couponRequest?.code, me.couponRequest?.review].join(":");

/**
 * Dados do painel (saldo, pagamento, código de saldo, vitrine). `reload` relê a ficha e os números depois de pedir
 * pagamento ou mexer no código de saldo, sem tirar a tela do lugar.
 */
export function useAffiliateHome() {
  const me = useAffiliateMe();
  const portal = useAffiliatePortal();
  const { refresh } = useAffiliateSession();
  const home = useAsync(() => loadAffiliateHome(portal, container.store, me), homeKeyOf(me), {
    keepPrevious: true,
  });
  const reload = () => {
    refresh();
    home.retry();
  };
  return { home, reload };
}
