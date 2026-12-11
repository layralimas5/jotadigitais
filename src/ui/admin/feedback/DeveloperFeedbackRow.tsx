import { Archive, ArchiveRestore, LifeBuoy, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { AdminDeps } from "@/application/admin-use-cases";
import { setDeveloperFeedbackShelf } from "@/application/feedback-use-cases";
import { awaitsDeveloper, type DeveloperShelf, type SiteFeedback } from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useMutation } from "../hooks";
import { NEW_SUPPORT_TICKET_PATH } from "../navigation";
import { useToast } from "../toast";
import { FeedbackRow, ForwardNote } from "./FeedbackRow";
import { forwardStateOf } from "./forward-state";

// Devolve true para separar "deu certo" do `undefined` de quando a gravação falha.
const moveTo = (deps: AdminDeps, id: string, shelf: DeveloperShelf) => setDeveloperFeedbackShelf(deps, id, shelf).then(() => true);

const SHELF_TOAST: Record<DeveloperShelf, string> = {
  inbox: "Mensagem de volta na sua caixa.",
  archived: "Mensagem arquivada. Ela fica no filtro Arquivadas.",
  deleted: "Mensagem excluída da sua Ouvidoria.",
};

interface DeveloperFeedbackRowProps {
  feedback: SiteFeedback;
  readOnly: boolean;
  /** Painel "Encaminhadas pelo Jota": o "Tornar chamado" fica à vista, na linha fechada. */
  quickTicket?: boolean;
  canOpenSupport: boolean;
  onChanged: () => void;
}

/**
 * A linha como a desenvolvedora vê: lê a caixa do Jota, abre chamado da mensagem e arquiva ou exclui só da visão
 * dela (a caixa do Jota não muda).
 */
export function DeveloperFeedbackRow({ feedback, readOnly, quickTicket = false, canOpenSupport, onChanged }: DeveloperFeedbackRowProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const shelf = useMutation(moveTo);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const showQuickTicket = quickTicket && awaitsDeveloper(feedback);
  const archived = feedback.developerShelf === "archived";
  const makeTicket = () => navigate(NEW_SUPPORT_TICKET_PATH, { state: forwardStateOf(feedback) });

  const move = async (next: DeveloperShelf) => {
    if (readOnly || !(await shelf.run(feedback.id, next))) return;
    setConfirmingDelete(false);
    toast.show(SHELF_TOAST[next]);
    onChanged();
  };

  return (
    <FeedbackRow
      feedback={feedback}
      badges={archived && <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[0.68rem] font-semibold text-mist">Arquivada</span>}
      trailing={
        showQuickTicket && (
          <Button onClick={makeTicket} disabled={readOnly} className="shrink-0">
            <LifeBuoy aria-hidden className="size-4" /> <span className="max-sm:sr-only">Tornar chamado</span>
          </Button>
        )
      }
    >
      <ForwardNote feedback={feedback} canOpenSupport={canOpenSupport} />
      {shelf.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#ff7a7a]">
          {shelf.error.message}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {!feedback.ticketId && !showQuickTicket && (
          <Button variant="secondary" onClick={makeTicket} disabled={readOnly}>
            <LifeBuoy aria-hidden className="size-4" /> Abrir chamado
          </Button>
        )}
        {archived ? (
          <Button variant="secondary" onClick={() => void move("inbox")} disabled={readOnly || shelf.pending}>
            <ArchiveRestore aria-hidden className="size-4" /> Desarquivar
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void move("archived")} disabled={readOnly || shelf.pending}>
            <Archive aria-hidden className="size-4" /> Arquivar
          </Button>
        )}
        <Button variant="ghost" onClick={() => setConfirmingDelete(true)} disabled={readOnly || shelf.pending}>
          <Trash2 aria-hidden className="size-4" /> Excluir
        </Button>
      </div>
      <ConfirmDialog
        open={confirmingDelete}
        title="Excluir esta mensagem?"
        description="Ela some da sua Ouvidoria. Na caixa do Jota a mensagem continua como está."
        confirmLabel="Excluir"
        pending={shelf.pending}
        onConfirm={() => void move("deleted")}
        onClose={() => setConfirmingDelete(false)}
      />
    </FeedbackRow>
  );
}
