import { Archive, ArchiveRestore, Check, Eye, EyeOff, LifeBuoy, MessageCircle, Send, Trash2, Undo2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { removeSiteFeedback, setSiteFeedbackForwarded, setSiteFeedbackPublished, setSiteFeedbackStatus } from "@/application/feedback-use-cases";
import type { AdminDeps } from "@/application/admin-use-cases";
import {
  FEEDBACK_KIND_LABEL,
  awaitsDeveloper,
  canPublishFeedback,
  praiseAuthorOf,
  publicFirstNameOf,
  type FeedbackKind,
  type FeedbackStatus,
  type SiteFeedback,
} from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { FEEDBACK_KIND_ICON } from "@/ui/components/feedback/feedback-kind";
import { cn } from "@/ui/lib/cn";
import { useMutation } from "../hooks";
import { NEW_SUPPORT_TICKET_PATH, SUPPORT_PATH } from "../navigation";
import { firstNameOf, formatPhone, whatsappChatUrl } from "../lib/whatsapp";
import { useToast } from "../toast";
import { forwardStateOf } from "./forward-state";

const KIND_TONE: Record<FeedbackKind, string> = {
  idea: "border-amber-300/30 bg-amber-300/[0.08] text-amber-200",
  problem: "border-alert/30 bg-alert/[0.08] text-[#ff9a9a]",
  praise: "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-200",
  complaint: "border-pink/30 bg-pink/[0.08] text-pink",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Devolvem true para separar "deu certo" do `undefined` de quando a gravação falha.
const changeStatus = (deps: AdminDeps, id: string, status: FeedbackStatus) => setSiteFeedbackStatus(deps, id, status).then(() => true);
const changePublished = (deps: AdminDeps, id: string, published: boolean) => setSiteFeedbackPublished(deps, id, published).then(() => true);
const changeForwarded = (deps: AdminDeps, id: string, forwarded: boolean) => setSiteFeedbackForwarded(deps, id, forwarded).then(() => true);
const dropFeedback = (deps: AdminDeps, id: string) => removeSiteFeedback(deps, id).then(() => true);

function replyMessage(feedback: SiteFeedback): string {
  const greeting = feedback.name ? `Oi, ${firstNameOf(feedback.name)}!` : "Oi!";
  return `${greeting} Aqui é o Jota, da Jota Digitais. Recebi a mensagem que você mandou na ouvidoria do site. `;
}

function KindBadge({ kind }: { kind: FeedbackKind }) {
  const Icon = FEEDBACK_KIND_ICON[kind];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold", KIND_TONE[kind])}>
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

interface FeedbackCardProps {
  feedback: SiteFeedback;
  readOnly: boolean;
  /** A desenvolvedora: sem os botões da caixa, que é do Jota. */
  viewOnly?: boolean;
  /** Painel "Encaminhadas pelo Jota": a mensagem que espera a desenvolvedora ganha o "Tornar chamado". */
  canMakeTicket?: boolean;
  /** Quem vê abre o Suporte (o ajudante não usa): o link do chamado só aparece para ele. */
  canOpenSupport: boolean;
  onChanged: () => void;
}

/** Em que pé está a mensagem com a desenvolvedora: virou chamado ou está esperando ela olhar. */
function ForwardNote({ feedback, canOpenSupport }: { feedback: SiteFeedback; canOpenSupport: boolean }) {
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

export function FeedbackCard({ feedback, readOnly, viewOnly = false, canMakeTicket = false, canOpenSupport, onChanged }: FeedbackCardProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const status = useMutation(changeStatus);
  const publish = useMutation(changePublished);
  const forward = useMutation(changeForwarded);
  const remove = useMutation(dropFeedback);
  const busy = status.pending || publish.pending || forward.pending || remove.pending;
  const error = status.error ?? publish.error ?? forward.error ?? remove.error;
  const waitingDeveloper = awaitsDeveloper(feedback);
  const onSite = feedback.publishedAt !== null;
  const isNew = feedback.status === "new";
  const archived = feedback.status === "archived";

  const setStatus = async (next: FeedbackStatus, message?: string) => {
    if (readOnly || !(await status.run(feedback.id, next))) return;
    if (message) toast.show(message);
    onChanged();
  };

  const setOnSite = async (published: boolean) => {
    if (readOnly || !(await publish.run(feedback.id, published))) return;
    toast.show(published ? "Elogio no site, só com o primeiro nome." : "Elogio fora do site.");
    onChanged();
  };

  const setForwarded = async (forwarded: boolean) => {
    if (readOnly || !(await forward.run(feedback.id, forwarded))) return;
    toast.show(forwarded ? "Encaminhada para a desenvolvedora." : "Encaminhamento desfeito.");
    onChanged();
  };

  const reply = () => {
    if (!feedback.whatsapp) return;
    window.open(whatsappChatUrl(feedback.whatsapp, replyMessage(feedback)), "_blank", "noopener,noreferrer");
    if (isNew) void setStatus("read");
  };

  const drop = async () => {
    if (!window.confirm("Apagar esta mensagem da ouvidoria? Não dá para desfazer.")) return;
    if (!(await remove.run(feedback.id))) return;
    toast.show("Mensagem apagada.");
    onChanged();
  };

  return (
    <li className={cn("rounded-2xl border bg-surface/60 p-4", isNew ? "border-electric/40" : "border-line")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <KindBadge kind={feedback.kind} />
          {isNew && <span className="rounded-full bg-electric/15 px-2 py-0.5 text-[0.68rem] font-semibold text-electric-soft">Nova</span>}
          {onSite && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[0.68rem] font-semibold text-emerald-200">
              <Eye aria-hidden className="size-3" /> No site
            </span>
          )}
          {archived && <span className="rounded-full border border-white/15 px-2 py-0.5 text-[0.68rem] font-semibold text-mist">Arquivada</span>}
        </div>
        <time dateTime={feedback.createdAt} className="text-xs text-mist tabular-nums">
          {dateTime.format(new Date(feedback.createdAt))}
        </time>
      </div>

      <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line text-fog">{feedback.message}</p>
      <p className="mt-3 text-xs text-mist">
        <Author feedback={feedback} />
      </p>

      {onSite && (
        <p className="mt-1 text-xs text-emerald-200">No site aparece como: {praiseAuthorOf(publicFirstNameOf(feedback.name))}</p>
      )}

      <ForwardNote feedback={feedback} canOpenSupport={canOpenSupport} />

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#ff7a7a]">
          {error.message}
        </p>
      )}

      {!viewOnly && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {isNew && (
            <Button variant="secondary" onClick={() => void setStatus("read")} disabled={busy || readOnly}>
              <Check aria-hidden className="size-4" /> Marcar como lida
            </Button>
          )}
          {canPublishFeedback(feedback) &&
            (onSite ? (
              <Button variant="secondary" onClick={() => void setOnSite(false)} disabled={busy || readOnly}>
                <EyeOff aria-hidden className="size-4" /> Tirar do site
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void setOnSite(true)} disabled={busy || readOnly}>
                <Eye aria-hidden className="size-4" /> Mostrar no site
              </Button>
            ))}
          {feedback.whatsapp && (
            <Button variant="secondary" onClick={reply} disabled={busy}>
              <MessageCircle aria-hidden className="size-4" /> Responder
            </Button>
          )}
          {!feedback.ticketId &&
            (feedback.forwardedAt ? (
              <Button variant="ghost" onClick={() => void setForwarded(false)} disabled={busy || readOnly}>
                <Undo2 aria-hidden className="size-4" /> Desfazer encaminhamento
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void setForwarded(true)} disabled={busy || readOnly}>
                <Send aria-hidden className="size-4" /> Encaminhar para a desenvolvedora
              </Button>
            ))}
          {archived ? (
            <Button variant="ghost" onClick={() => void setStatus("read", "Mensagem de volta na caixa.")} disabled={busy || readOnly}>
              <ArchiveRestore aria-hidden className="size-4" /> Desarquivar
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => void setStatus("archived", "Mensagem arquivada.")} disabled={busy || readOnly}>
              <Archive aria-hidden className="size-4" /> Arquivar
            </Button>
          )}
          <Button variant="ghost" onClick={() => void drop()} disabled={busy || readOnly} aria-label="Apagar mensagem">
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      )}

      {canMakeTicket && waitingDeveloper && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          <Button onClick={() => navigate(NEW_SUPPORT_TICKET_PATH, { state: forwardStateOf(feedback) })} disabled={readOnly}>
            <LifeBuoy aria-hidden className="size-4" /> Tornar chamado
          </Button>
        </div>
      )}
    </li>
  );
}
