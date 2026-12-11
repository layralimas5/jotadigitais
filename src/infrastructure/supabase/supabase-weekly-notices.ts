import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { RestockAnnouncementRepository } from "@/application/weekly-notice-use-cases";
import type { RestockAnnouncement, RestockAnswer } from "@/domain/weekly-notices";
import { fail, failFromRpc } from "./supabase-repositories";

const COLUMNS = "id, week_start, next_batch_on, cart_opens_on, note, answered_at";

const rowSchema = z.object({
  id: z.string(),
  week_start: z.string(),
  next_batch_on: z.string().nullable(),
  cart_opens_on: z.string().nullable(),
  note: z.string().nullable(),
  answered_at: z.string(),
});

function toAnnouncement(raw: unknown): RestockAnnouncement {
  const row = rowSchema.parse(raw);
  return {
    id: row.id,
    weekStart: row.week_start,
    nextBatchOn: row.next_batch_on,
    cartOpensOn: row.cart_opens_on,
    note: row.note,
    answeredAt: row.answered_at,
  };
}

export class SupabaseRestockAnnouncementRepository implements RestockAnnouncementRepository {
  constructor(private readonly client: SupabaseClient) {}

  async findWeek(weekStart: string): Promise<RestockAnnouncement | null> {
    const { data, error } = await this.client.from("restock_announcements").select(COLUMNS).eq("week_start", weekStart).maybeSingle();
    if (error) fail(error);
    return data ? toAnnouncement(data) : null;
  }

  async listAll(): Promise<RestockAnnouncement[]> {
    const { data, error } = await this.client.from("restock_announcements").select(COLUMNS).order("week_start", { ascending: false });
    if (error) fail(error);
    return (data ?? []).map(toAnnouncement);
  }

  async answer(answer: RestockAnswer): Promise<void> {
    const { error } = await this.client.rpc("answer_restock_prompt", {
      p_next_batch_on: answer.nextBatchOn,
      p_cart_opens_on: answer.cartOpensOn,
      p_note: answer.note,
    });
    if (error) failFromRpc(error);
  }
}
