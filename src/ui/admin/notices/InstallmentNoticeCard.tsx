import { CalendarClock } from "lucide-react";
import { confirmInstallmentPaid } from "@/application/installment-notice-use-cases";
import { INSTALLMENT_NOTICE_COPY, type InstallmentNoticeStage } from "@/domain/installment-notice";
import { Button } from "@/ui/components/Button";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import { FloatingCard } from "./FloatingCard";

interface InstallmentNoticeCardProps {
  stage: InstallmentNoticeStage;
  /** Falso quando a desenvolvedora está vendo ou testando como o Jota: o "Já paguei" só fecha o card. */
  sendsForReal: boolean;
  /** Fecha por hoje: amanhã o card volta enquanto ele não disser que pagou. */
  onLater: () => void;
  onPaid: () => void;
}

/** Lembrete da parcela da Layra, com "Já paguei" que avisa ela pelo chat. */
export function InstallmentNoticeCard({ stage, sendsForReal, onLater, onPaid }: InstallmentNoticeCardProps) {
  const copy = INSTALLMENT_NOTICE_COPY[stage];
  const send = useMutation(confirmInstallmentPaid);
  const toast = useToast();

  const confirmPaid = async () => {
    if (sendsForReal && !(await send.run())) return;
    toast.show("Pronto, a Layra foi avisada. Obrigada!");
    onPaid();
  };

  return (
    <FloatingCard icon={CalendarClock} title={copy.title} onClose={onLater} closeLabel="Lembrar amanhã">
      <p>{copy.body}</p>
      {send.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#ff7a7a]">
          {send.error.message}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="secondary" className="h-9 flex-1 px-3" onClick={onLater}>
          Lembrar amanhã
        </Button>
        <Button type="button" className="h-9 flex-1 px-3" disabled={send.pending} onClick={() => void confirmPaid()}>
          {send.pending ? "Avisando…" : "Já paguei"}
        </Button>
      </div>
    </FloatingCard>
  );
}
