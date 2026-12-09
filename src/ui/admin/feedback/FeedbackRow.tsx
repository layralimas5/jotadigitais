import { ChevronDown, Eye, LifeBuoy, Send } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { FEEDBACK_KIND_LABEL, type FeedbackKind, type SiteFeedback } from "@/domain/site-feedback";
import { FEEDBACK_KIND_ICON } from "@/ui/components/feedback/feedback-kind";
import { cn } from "@/ui/lib/cn";
import { formatPhone } from "../lib/whatsapp";
import { SUPPORT_PATH } from "../navigation";

const KIND_TONE: Record<FeedbackKind, string> = {
  idea: "border-amber-300/30 bg-amber-300/[0.08] text-amber-200",
  problem: "border-alert/30 bg-alert/[0.08] text-[#ff9a9a]",
  praise: "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-200",
  complaint: "border-pink/30 bg-pink/[0.08] text-pink",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

function KindBadge({ kind }: { kind: FeedbackKind }) {
  const Icon = FEEDBACK_KIND_ICON[kind];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold", KIND_TONE[kind])}>
      <Icon aria-hidden className="size-3.5" />
      {FEEDBACK_KIND_LABEL[kind]}
    </span>
  );
}

function Author({ feedback }: { feedback: SiteFeedback }) {
  if (!feedback.name && !feedback.whatsapp) return <span>Anônimo</span>;
  return (
    <span>
      {feedback.name ?? "Sem nome"}
      {feedback.whatsapp && <span className="tabular-nums"> · {formatPhone(feedback.whatsapp)}</span>}
    </span>
  );
}

const STATE_BADGE = "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold";

/** Em que pé a mensagem está, num selo curto para a linha fechada. */
function StateBadge({ feedback }: { feedback: SiteFeedback }) {
  if (feedback.ticketId) {
    return (
      <span className={cn(STATE_BADGE, "bg-violet/20 text-violet-200")}>
        <LifeBuoy aria-hidden className="size-3" /> Virou chamado
      </span>
    );
  }
  if (feedback.forwardedAt) {
    return (
      <span className={cn(STATE_BADGE, "bg-violet/20 text-violet-200")}>
        <Send aria-hidden className="size-3" /> Encaminhada
      </span>
    );
  }
  return null;
}

/** Em que pé está a mensagem com a desenvolvedora: virou chamado ou está esperando ela olhar. */
export function ForwardNote({ feedback, canOpenSupport }: { feedback: SiteFeedback; canOpenSupport: boolean }) {
  if (feedback.ticketId) {
    return (
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-violet-200">
        <LifeBuoy aria-hidden className="size-3.5" />
        {canOpenSupport ? (
          <Link to={`${SUPPORT_PATH}/${feedback.ticketId}`} className="underline underline-offset-4 hover:text-white">
            Virou chamado: ver o chamado
          </Link>
        ) : (
          "Virou chamado"
        )}
      </p>
    );
  }
  if (!feedback.forwardedAt) return null;
  return (
    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-violet-200">
      <Send aria-hidden className="size-3.5" />
      Encaminhada para a desenvolvedora em {dateTime.format(new Date(feedback.forwardedAt))}
    </p>
  );
}

interface FeedbackRowProps {
  feedback: SiteFeedback;
  /** Mensagem que ainda pede atenção: a borda fica acesa. */
  highlight?: boolean;
  /** Selos a mais na linha fechada (ex.: "Nova"). */
  badges?: ReactNode;
  /** Botão que fica à vista na linha fechada. */
  trailing?: ReactNode;
  /** O que aparece embaixo da mensagem inteira quando a linha abre: avisos e botões de quem está vendo. */
  children?: ReactNode;
}

/**
 * Mensagem da ouvidoria em linha, como na aba E-mails: fechada mostra o assunto, o começo da mensagem e quem
 * escreveu; tocar abre a mensagem inteira ali mesmo, com o que cada papel pode fazer.
 */
export function FeedbackRow({ feedback, highlight = false, badges, trailing, children }: FeedbackRowProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <li className={cn("rounded-2xl border bg-surface/60 transition-colors hover:bg-surface", highlight ? "border-electric/40" : "border-line")}>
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
                <Author feedback={feedback} /> · <time dateTime={feedback.createdAt}>{dateTime.format(new Date(feedback.createdAt))}</time>
              </span>
              {badges}
              {feedback.publishedAt && (
                <span className={cn(STATE_BADGE, "bg-emerald-400/15 text-emerald-200")}>
                  <Eye aria-hidden className="size-3" /> No site
                </span>
              )}
              <StateBadge feedback={feedback} />
            </span>
          </span>
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-mist transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
        {trailing}
      </div>
      <div id={panelId} hidden={!open} className="border-t border-line px-4 pt-3 pb-4">
        <p className="text-sm leading-relaxed break-words whitespace-pre-line text-fog">{feedback.message}</p>
        {children}
      </div>
    </li>
  );
}
