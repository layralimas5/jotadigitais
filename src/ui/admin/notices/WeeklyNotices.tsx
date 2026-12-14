import { AnimatePresence } from "framer-motion";
import { useState } from "react";
import { findWeekRestockAnnouncement } from "@/application/weekly-notice-use-cases";
import { brazilDayOf, maintenanceNoticeOf, restockPromptDue } from "@/domain/weekly-notices";
import { useAdminQuery } from "../hooks";
import { FLOATING_CARD_AREA } from "./FloatingCard";
import { InstallmentNoticeCard } from "./InstallmentNoticeCard";
import { MaintenanceNoticeCard } from "./MaintenanceNoticeCard";
import { RestockPromptCard } from "./RestockPromptCard";
import { useDailyDismissal } from "./use-daily-dismissal";
import { useInstallmentNotice } from "./use-installment-notice";

/**
 * Cards do Jota no canto da tela (pedido da Layra em 11/12): aviso de atualização no fim de semana e na segunda,
 * e a pergunta da remessa de segunda a sexta até ele responder. Cada um aparece uma vez por dia neste aparelho,
 * e um de cada vez: na segunda, a pergunta da remessa vem depois que ele fecha o aviso de atualização.
 * O lembrete da parcela da Layra (a partir de 19/12) vem antes de todos.
 * Ficam no meio da tela, no computador e no celular.
 */
export function WeeklyNotices() {
  const [day] = useState(() => brazilDayOf(new Date()));
  const maintenance = maintenanceNoticeOf(day.weekday);
  const maintenanceSeen = useDailyDismissal(`maintenance-${maintenance ?? "none"}`, day.date);
  const restockSeen = useDailyDismissal("restock", day.date);
  const [answered, setAnswered] = useState(false);
  const installment = useInstallmentNotice(day.date);
  const week = useAdminQuery((deps) => findWeekRestockAnnouncement(deps, day.weekStart), `restock-week:${day.weekStart}`);
  const showRestock =
    !restockSeen.dismissed && !answered && week.status === "success" && restockPromptDue(day.weekday, week.data !== null);
  const showInstallment = installment.stage !== null || installment.checking;
  const showMaintenance = maintenance !== null && !maintenanceSeen.dismissed && !showInstallment;

  return (
    <section
      aria-label="Avisos da semana"
      className={FLOATING_CARD_AREA}
    >
      <AnimatePresence initial={false}>
        {installment.stage && (
          <InstallmentNoticeCard
            key="installment"
            stage={installment.stage}
            sendsForReal={installment.sendsForReal}
            onLater={installment.later}
            onPaid={installment.markPaid}
          />
        )}
        {showMaintenance && <MaintenanceNoticeCard key="maintenance" notice={maintenance} onClose={maintenanceSeen.dismiss} />}
        {showRestock && !showMaintenance && !showInstallment && <RestockPromptCard key="restock" onLater={restockSeen.dismiss} onAnswered={() => setAnswered(true)} />}
      </AnimatePresence>
    </section>
  );
}
