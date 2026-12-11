import type { RestockAnnouncementRepository } from "@/application/weekly-notice-use-cases";
import { brazilDayOf, type RestockAnnouncement, type RestockAnswer } from "@/domain/weekly-notices";
import { newId, simulateLatency, type DemoDatabase } from "./demo-database";

/** Mesma regra de `answer_restock_prompt`: uma resposta por semana, a nova troca a anterior. */
export class DemoRestockAnnouncementRepository implements RestockAnnouncementRepository {
  constructor(private readonly db: DemoDatabase) {}

  async findWeek(weekStart: string): Promise<RestockAnnouncement | null> {
    return (this.db.read().restockAnnouncements ?? []).find((item) => item.weekStart === weekStart) ?? null;
  }

  async listAll(): Promise<RestockAnnouncement[]> {
    return [...(this.db.read().restockAnnouncements ?? [])].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }

  async answer(answer: RestockAnswer): Promise<void> {
    await simulateLatency();
    const { weekStart } = brazilDayOf(new Date());
    this.db.write((state) => {
      const others = (state.restockAnnouncements ?? []).filter((item) => item.weekStart !== weekStart);
      state.restockAnnouncements = [...others, { ...answer, id: newId("rst"), weekStart, answeredAt: new Date().toISOString() }];
    });
  }
}
