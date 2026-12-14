import type { AdminTagMessageRepository } from "@/application/ports";
import type { TagMessages } from "@/domain/tag-message";
import { simulateLatency, type DemoDatabase } from "./demo-database";

export class DemoTagMessageRepository implements AdminTagMessageRepository {
  constructor(private readonly db: DemoDatabase) {}

  async list(): Promise<TagMessages> {
    return this.db.read().tagMessages ?? {};
  }

  async set(key: string, message: string | null): Promise<void> {
    await simulateLatency();
    this.db.write((state) => {
      const next = { ...state.tagMessages };
      if (message === null) delete next[key];
      else next[key] = message;
      state.tagMessages = next;
    });
  }
}
