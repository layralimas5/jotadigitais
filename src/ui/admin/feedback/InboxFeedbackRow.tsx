import { Archive, ArchiveRestore, Check, Eye, EyeOff, MessageCircle, Send, Trash2, Undo2 } from "lucide-react";
import { removeSiteFeedback, setSiteFeedbackForwarded, setSiteFeedbackPublished, setSiteFeedbackStatus } from "@/application/feedback-use-cases";
import type { AdminDeps } from "@/application/admin-use-cases";
import { canPublishFeedback, praiseAuthorOf, publicFirstNameOf, type FeedbackStatus, type SiteFeedback } from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { useMutation } from "../hooks";
import { firstNameOf, whatsappChatUrl } from "../lib/whatsapp";
import { useToast } from "../toast";
import { FeedbackRow, ForwardNote } from "./FeedbackRow";

// Devolvem true para separar "deu certo" do `undefined` de quando a gravação falha.
const changeStatus = (deps: AdminDeps, id: string, status: FeedbackStatus) => setSiteFeedbackStatus(deps, id, status).then(() => true);
const changePublished = (deps: AdminDeps, id: string, published: boolean) => setSiteFeedbackPublished(deps, id, published).then(() => true);
const changeForwarded = (deps: AdminDeps, id: string, forwarded: boolean) => setSiteFeedbackForwarded(deps, id, forwarded).then(() => true);
const dropFeedback = (deps: AdminDeps, id: string) => removeSiteFeedback(deps, id).then(() => true);

function replyMessage(feedback: SiteFeedback): string {
  const greeting = feedback.name ? `Oi, ${firstNameOf(feedback.name)}!` : "Oi!";
  return `${greeting} Aqui é o Jota, da Jota Digitais. Recebi a mensagem que você mandou na ouvidoria do site. `;
}

const SMALL_BADGE = "shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold";

interface InboxFeedbackRowProps {
  feedback: SiteFeedback;
  readOnly: boolean;
  /** Quem vê abre o Suporte (o ajudante não usa): o link do chamado só aparece para ele. */
  canOpenSupport: boolean;
  onChanged: () => void;
}

/** A linha na caixa do Jota: aberta, mostra a mensagem inteira e tudo o que ele faz com ela. */
export function InboxFeedbackRow({ feedback, readOnly, canOpenSupport, onChanged }: InboxFeedbackRowProps) {
  const toast = useToast();
  const status = useMutation(changeStatus);
  const publish = useMutation(changePublished);
  const forward = useMutation(changeForwarded);
  const remove = useMutation(dropFeedback);
  const busy = status.pending || publish.pending || forward.pending || remove.pending;
  const error = status.error ?? publish.error ?? forward.error ?? remove.error;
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
    <FeedbackRow
      feedback={feedback}
      highlight={isNew}
      badges={
        <>
          {isNew && <span className={`${SMALL_BADGE} bg-electric/15 text-electric-soft`}>Nova</span>}
          {archived && <span className={`${SMALL_BADGE} border border-white/15 text-mist`}>Arquivada</span>}
        </>
      }
    >
      {onSite && <p className="mt-2 text-xs text-emerald-200">No site aparece como: {praiseAuthorOf(publicFirstNameOf(feedback.name))}</p>}
      <ForwardNote feedback={feedback} canOpenSupport={canOpenSupport} />
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#ff7a7a]">
          {error.message}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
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
    </FeedbackRow>
  );
}
