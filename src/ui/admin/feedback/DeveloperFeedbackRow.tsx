import { LifeBuoy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { awaitsDeveloper, type SiteFeedback } from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { NEW_SUPPORT_TICKET_PATH } from "../navigation";
import { FeedbackRow, ForwardNote } from "./FeedbackRow";
import { forwardStateOf } from "./forward-state";

interface DeveloperFeedbackRowProps {
  feedback: SiteFeedback;
  readOnly: boolean;
  /** Painel "Encaminhadas pelo Jota": o "Tornar chamado" fica à vista, na linha fechada. */
  quickTicket?: boolean;
  canOpenSupport: boolean;
}

/** A linha como a desenvolvedora vê: ela só lê a caixa do Jota e pode abrir chamado da mensagem. */
export function DeveloperFeedbackRow({ feedback, readOnly, quickTicket = false, canOpenSupport }: DeveloperFeedbackRowProps) {
  const navigate = useNavigate();
  const showQuickTicket = quickTicket && awaitsDeveloper(feedback);
  const makeTicket = () => navigate(NEW_SUPPORT_TICKET_PATH, { state: forwardStateOf(feedback) });

  return (
    <FeedbackRow
      feedback={feedback}
      trailing={
        showQuickTicket && (
          <Button onClick={makeTicket} disabled={readOnly} className="shrink-0">
            <LifeBuoy aria-hidden className="size-4" /> <span className="max-sm:sr-only">Tornar chamado</span>
          </Button>
        )
      }
    >
      <ForwardNote feedback={feedback} canOpenSupport={canOpenSupport} />
      {!feedback.ticketId && !showQuickTicket && (
        <div className="mt-3">
          <Button variant="secondary" onClick={makeTicket} disabled={readOnly}>
            <LifeBuoy aria-hidden className="size-4" /> Abrir chamado
          </Button>
        </div>
      )}
    </FeedbackRow>
  );
}
