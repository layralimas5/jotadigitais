import { CreditCard, KeyRound, MonitorX, PackageX, ShoppingCart, Siren, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { listSupportTickets } from "@/application/support-use-cases";
import { isOpenUrgent, NOT_URGENT_EXAMPLES, URGENT_REASON_TEXT, URGENT_REASONS, type UrgentReason } from "@/domain/support-ticket";
import { Button } from "@/ui/components/Button";
import { Modal } from "../components/Modal";
import { useAdminQuery } from "../hooks";

interface UrgentConfirmDialogProps {
  open: boolean;
  /** Chamado que está sendo marcado urgente; fica fora da contagem da fila. Nulo para chamado novo. */
  currentTicketId: string | null;
  pending?: boolean;
  onConfirmUrgent: () => void;
  onChooseNormal: () => void;
  onClose: () => void;
}

const LISTED_URGENTS = 4;

const URGENT_REASON_ICON: Record<UrgentReason, LucideIcon> = {
  payment: CreditCard,
  checkout: ShoppingCart,
  delivery: PackageX,
  access: KeyRound,
  offline: MonitorX,
};

function UrgentCriteria() {
  return (
    <section aria-labelledby="urgent-criteria-title" className="grid gap-3">
      <h3 id="urgent-criteria-title" className="text-sm font-medium text-white">
        É urgente quando trava venda, dinheiro ou acesso <strong>agora</strong>:
      </h3>
      <ul className="grid gap-2">
        {URGENT_REASONS.map((reason) => {
          const Icon = URGENT_REASON_ICON[reason];
          const { label, example } = URGENT_REASON_TEXT[reason];
          return (
            <li key={reason} className="flex items-start gap-3 rounded-2xl border border-alert/25 bg-alert/[0.06] px-3 py-2.5">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-alert" />
              <span className="text-sm leading-snug">
                <span className="block font-medium text-white">{label}</span>
                <span className="block text-mist">{example}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="rounded-2xl border border-line-strong px-3 py-2.5">
        <p className="text-sm font-medium text-white">Não é urgente, vai como normal:</p>
        <ul className="mt-1 grid gap-0.5 text-sm text-mist">
          {NOT_URGENT_EXAMPLES.map((example) => (
            <li key={example}>• {example}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function UrgentQueue({ currentTicketId }: { currentTicketId: string | null }) {
  const tickets = useAdminQuery((deps) => listSupportTickets(deps, "admin"), "admin-support-urgent-queue");
  if (tickets.status === "loading") return <p className="text-sm text-mist">Conferindo a fila de urgentes…</p>;
  if (tickets.status === "error") return null;
  const urgents = tickets.data.filter((ticket) => ticket.id !== currentTicketId && isOpenUrgent(ticket));

  if (urgents.length === 0) {
    return <p className="text-sm text-mist">Hoje não tem nenhum outro chamado urgente na fila.</p>;
  }
  return (
    <div className="rounded-2xl border border-line-strong p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-[#ffd0d0]">
        <Siren aria-hidden className="size-4 shrink-0" />
        {urgents.length === 1 ? "Já tem 1 chamado urgente na fila:" : `Já tem ${urgents.length} chamados urgentes na fila:`}
      </p>
      <ul className="mt-2 grid gap-1 text-sm text-fog">
        {urgents.slice(0, LISTED_URGENTS).map((ticket) => (
          <li key={ticket.id} className="truncate">
            <Link to={`/admin/suporte/${ticket.id}`} target="_blank" className="hover:text-white hover:underline">
              • {ticket.title}
            </Link>
          </li>
        ))}
        {urgents.length > LISTED_URGENTS && <li className="text-mist">e mais {urgents.length - LISTED_URGENTS}.</li>}
      </ul>
      <p className="mt-2 text-xs text-mist">Cada urgente novo empurra esses para trás.</p>
    </div>
  );
}

/**
 * Card no meio da tela quando o Jota marca um chamado como urgente: mostra o que conta como urgente,
 * o que não conta e a fila atual, para urgente voltar a significar urgente.
 */
export function UrgentConfirmDialog({ open, currentTicketId, pending, onConfirmUrgent, onChooseNormal, onClose }: UrgentConfirmDialogProps) {
  return (
    <Modal open={open} placement="center" title="Esse chamado é mesmo urgente?" onClose={onClose}>
      <div className="grid gap-4">
        <UrgentCriteria />
        <UrgentQueue currentTicketId={currentTicketId} />
        <p className="text-sm text-white">Se encaixa em algum dos casos urgentes acima?</p>
        {/* No celular a lista passa da tela: os botões ficam presos no rodapé do card. */}
        <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-strong bg-surface px-5 pt-3 pb-5 sm:static sm:m-0 sm:flex-row sm:justify-end sm:border-0 sm:p-0">
          <Button variant="secondary" onClick={onChooseNormal} disabled={pending}>
            Não, deixar como normal
          </Button>
          <Button onClick={onConfirmUrgent} disabled={pending} className="bg-alert text-white shadow-none hover:bg-[#ff4d4d] hover:shadow-none">
            {pending ? "Aguarde…" : "Sim, é urgente"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
