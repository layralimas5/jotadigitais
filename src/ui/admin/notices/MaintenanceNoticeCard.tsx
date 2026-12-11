import { Wrench } from "lucide-react";
import { MAINTENANCE_COPY, type MaintenanceNotice } from "@/domain/weekly-notices";
import { Button } from "@/ui/components/Button";
import { FloatingCard } from "./FloatingCard";

/** Fim de semana: avisa que na segunda o sistema passa por atualização. Segunda: avisa que está sendo atualizado. */
export function MaintenanceNoticeCard({ notice, onClose }: { notice: MaintenanceNotice; onClose: () => void }) {
  const copy = MAINTENANCE_COPY[notice];
  return (
    <FloatingCard icon={Wrench} title={copy.title} onClose={onClose}>
      <p>{copy.body}</p>
      <Button type="button" variant="secondary" className="mt-3 h-9 w-full" onClick={onClose}>
        Entendi
      </Button>
    </FloatingCard>
  );
}
