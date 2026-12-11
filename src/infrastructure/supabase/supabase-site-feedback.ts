import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AdminSiteFeedbackRepository, SiteFeedbackService } from "@/application/ports";
import { TooManyAttemptsError } from "@/domain/errors";
import { DEVELOPER_SHELVES, FEEDBACK_KINDS, FEEDBACK_STATUSES, type DeveloperShelf, type FeedbackStatus, type PublicPraise, type SiteFeedback, type SiteFeedbackData } from "@/domain/site-feedback";
import { fail, failFromRpc } from "./supabase-repositories";

const COLUMNS = "id, kind, message, name, whatsapp, status, ticket_id, forwarded_at, published_at, developer_shelf, created_at";

const rowSchema = z.object({
  id: z.string(),
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string(),
  name: z.string().nullable(),
  whatsapp: z.string().nullable(),
  status: z.enum(FEEDBACK_STATUSES),
  ticket_id: z.string().nullable(),
  forwarded_at: z.string().nullable(),
  published_at: z.string().nullable(),
  developer_shelf: z.enum(DEVELOPER_SHELVES),
  created_at: z.string(),
});

const praiseRowSchema = z.object({ id: z.string(), first_name: z.string().nullable(), message: z.string() });

function toSiteFeedback(raw: unknown): SiteFeedback {
  const row = rowSchema.parse(raw);
  return {
    id: row.id,
    kind: row.kind,
    message: row.message,
    name: row.name,
    whatsapp: row.whatsapp,
    status: row.status,
    ticketId: row.ticket_id,
    forwardedAt: row.forwarded_at,
    publishedAt: row.published_at,
    developerShelf: row.developer_shelf,
    createdAt: row.created_at,
  };
}

export class SupabaseSiteFeedbackService implements SiteFeedbackService {
  constructor(private readonly client: SupabaseClient) {}

  async submit(data: SiteFeedbackData): Promise<void> {
    const { error } = await this.client.rpc("submit_site_feedback", {
      p_kind: data.kind,
      p_message: data.message,
      p_name: data.name,
      p_whatsapp: data.whatsapp,
    });
    if (error?.message.includes("too_many_attempts")) throw new TooManyAttemptsError();
    if (error) failFromRpc(error);
  }

  async listPraise(): Promise<PublicPraise[]> {
    const { data, error } = await this.client.rpc("list_public_praise");
    if (error) failFromRpc(error);
    return z
      .array(praiseRowSchema)
      .parse(data ?? [])
      .map((row) => ({ id: row.id, firstName: row.first_name, message: row.message }));
  }
}

export class SupabaseSiteFeedbackRepository implements AdminSiteFeedbackRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listAll(): Promise<SiteFeedback[]> {
    const { data, error } = await this.client.from("site_feedback").select(COLUMNS).order("created_at", { ascending: false });
    if (error) fail(error);
    return (data ?? []).map(toSiteFeedback);
  }

  async setStatus(id: string, status: FeedbackStatus): Promise<void> {
    const { error } = await this.client.from("site_feedback").update({ status }).eq("id", id);
    if (error) fail(error);
  }

  async setForwarded(id: string, forwarded: boolean): Promise<void> {
    const { error } = await this.client.rpc("forward_site_feedback", { p_id: id, p_forward: forwarded });
    if (error) failFromRpc(error);
  }

  async setPublished(id: string, published: boolean): Promise<void> {
    const { error } = await this.client
      .from("site_feedback")
      .update({ published_at: published ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) fail(error);
  }

  async linkTicket(id: string, ticketId: string): Promise<void> {
    const { error } = await this.client.from("site_feedback").update({ ticket_id: ticketId }).eq("id", id);
    if (error) fail(error);
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.client.from("site_feedback").delete().eq("id", id);
    if (error) fail(error);
  }
  async setDeveloperShelf(id: string, shelf: DeveloperShelf): Promise<void> {
    const { error } = await this.client.rpc("set_developer_feedback_shelf", { p_id: id, p_shelf: shelf });
    if (error) failFromRpc(error);
  }

}
