import { ChevronDown, Eye, LifeBuoy, Send } from "lucide-react";
import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { awaitsDeveloper, type SiteFeedback } from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { cn } from "@/ui/lib/cn";
import { NEW_SUPPORT_TICKET_PATH } from "../navigation";
import { Author, ForwardNote, KindBadge, feedbackDateTime } from "./FeedbackCard";
import { forwardStateOf } from "./forward-state";

/** Em que pé a mensagem está, num selo curto para a linha fechada. */
function StateBadge({ feedback }: { feedback: SiteFeedback }) {
  if (feedback.ticketId) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet/20 px-2 py-0.5 text-[0.68rem] font-semibold text-violet-200">
        <LifeBuoy aria-hidden className="size-3" /> Virou chamado
      </span>
    );
  }
  if (feedback.forwardedAt) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet/20 px-2 py-0.5 text-[0.68rem] font-semibold text-violet-200">
        <Send aria-hidden className="size-3" /> Encaminhada
      </span>
    );
  }
  if (feedback.publishedAt) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[0.68rem] font-semibold text-emerald-200">
        <Eye aria-hidden className="size-3" /> No site
      </span>
    );
  }
  return null;
}

interface FeedbackRowProps {
  feedback: SiteFeedback;
  readOnly: boolean;
  /** Painel "Encaminhadas pelo Jota": o "Tornar chamado" fica à vista, na linha fechada. */
  quickTicket?: boolean;
  canOpenSupport: boolean;
}

/**
 * Mensagem da ouvidoria em linha, como na aba E-mails: fechada mostra o assunto, o começo da mensagem e quem
 * escreveu; tocar abre a mensagem inteira ali mesmo, com o botão de abrir chamado. É a visão da desenvolvedora.
 */
export function FeedbackRow({ feedback, readOnly, quickTicket = false, canOpenSupport }: FeedbackRowProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const showQuickTicket = quickTicket && awaitsDeveloper(feedback);
  const makeTicket = () => navigate(NEW_SUPPORT_TICKET_PATH, { state: forwardStateOf(feedback) });

  return (
    <li className="rounded-2xl border border-line bg-surface/60 transition-colors hover:bg-surface">
      <div className="flex items-center gap-2 p-4">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <KindBadge kind={feedback.kind} />
              <span className="min-w-0 truncate font-semibold text-white">{feedback.message}</span>
            </span>
            <span className="mt-1 flex items-center gap-2 text-xs text-mist">
              <span className="min-w-0 truncate">
                <Author feedback={feedback} /> · <time dateTime={feedback.createdAt}>{feedbackDateTime.format(new Date(feedback.createdAt))}</time>
              </span>
              <StateBadge feedback={feedback} />
            </span>
          </span>
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-mist transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
        {showQuickTicket && (
          <Button onClick={makeTicket} disabled={readOnly} className="shrink-0">
            <LifeBuoy aria-hidden className="size-4" /> <span className="max-sm:sr-only">Tornar chamado</span>
          </Button>
        )}
      </div>
      <div id={panelId} hidden={!open} className="border-t border-line px-4 pt-3 pb-4">
        <p className="text-sm leading-relaxed break-words whitespace-pre-line text-fog">{feedback.message}</p>
        <ForwardNote feedback={feedback} canOpenSupport={canOpenSupport} />
        {!feedback.ticketId && !showQuickTicket && (
          <div className="mt-3">
            <Button variant="secondary" onClick={makeTicket} disabled={readOnly}>
              <LifeBuoy aria-hidden className="size-4" /> Abrir chamado
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}
