import { Gift, MessageCircle } from "lucide-react";
import { LOYALTY_MIN_PURCHASES, LOYALTY_PERCENT, LOYALTY_VALIDITY_DAYS, type LoyaltyWallet } from "@/domain/loyalty";
import { formatBRL } from "@/domain/money";
import { buttonClasses } from "@/ui/components/Button";
import { useMessageTemplates } from "../hooks";
import { formatDate } from "../lib/dates";
import { loyaltyMessage } from "../lib/messages";
import { WhatsAppContactLink } from "../whatsapp/WhatsAppContactLink";

/** Saldo na lista de Clientes: o disponível, ou quanto ainda vai liberar. */
export function LoyaltyAmount({ wallet }: { wallet: LoyaltyWallet | null }) {
  if (!wallet || (wallet.available === 0 && wallet.pending === 0)) return <span className="text-mist">—</span>;
  if (wallet.available === 0) return <span className="text-xs text-mist">{formatBRL(wallet.pending)} a liberar</span>;
  return <span className="font-semibold text-emerald-300 tabular-nums">{formatBRL(wallet.available)}</span>;
}

function LoyaltyStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mist">{label}</dt>
      <dd className="mt-1 font-display text-lg font-semibold text-white tabular-nums">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-mist">{hint}</dd>}
    </div>
  );
}

function NotifyButton({ name, whatsapp, wallet }: { name: string; whatsapp: string; wallet: LoyaltyWallet }) {
  const templates = useMessageTemplates();
  return (
    <WhatsAppContactLink
      phone={whatsapp}
      text={loyaltyMessage(templates, name, wallet)}
      label={`Avisar ${name} do cashback no WhatsApp`}
      className={buttonClasses({ variant: "secondary", className: "shrink-0" })}
    >
      <MessageCircle aria-hidden className="size-4" /> Avisar do cashback
    </WhatsAppContactLink>
  );
}

interface CardProps {
  name: string;
  whatsapp: string | null;
  wallet: LoyaltyWallet | null;
}

/** Cartão fidelidade na ficha do cliente: disponível, a liberar, usado e vencido. */
export function CustomerLoyaltyCard({ name, whatsapp, wallet }: CardProps) {
  return (
    <section aria-labelledby="cashback-title" className="mt-6 rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="cashback-title" className="flex items-center gap-2 font-display text-base font-semibold text-white">
            <Gift aria-hidden className="size-4 text-emerald-300" /> Cashback
          </h2>
          <p className="mt-1 text-xs text-mist">
            {LOYALTY_PERCENT}% de cada compra a partir da {LOYALTY_MIN_PURCHASES}ª, liberado no fim da garantia e válido por{" "}
            {LOYALTY_VALIDITY_DAYS} dias. Entra sozinho no checkout com o mesmo CPF e WhatsApp.
          </p>
        </div>
        {wallet && wallet.available > 0 && whatsapp && <NotifyButton name={name} whatsapp={whatsapp} wallet={wallet} />}
      </div>
      {wallet ? (
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <LoyaltyStat
            label="Disponível"
            value={formatBRL(wallet.available)}
            hint={wallet.nextExpiryAt ? `Vence em ${formatDate(wallet.nextExpiryAt)}` : undefined}
          />
          <LoyaltyStat
            label="A liberar"
            value={formatBRL(wallet.pending)}
            hint={wallet.nextReleaseAt ? `Libera em ${formatDate(wallet.nextReleaseAt)}` : wallet.pending > 0 ? "Depois da entrega" : undefined}
          />
          <LoyaltyStat label="Já usado" value={formatBRL(wallet.used)} />
          <LoyaltyStat label="Vencido" value={formatBRL(wallet.expired)} />
        </dl>
      ) : (
        <p className="mt-4 text-sm text-mist">Ainda sem cashback: começa a ganhar a partir da {LOYALTY_MIN_PURCHASES}ª compra paga.</p>
      )}
    </section>
  );
}
