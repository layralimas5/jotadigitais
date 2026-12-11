import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ErrorAuditRepository, ErrorReporter } from "@/application/error-reporting";
import { ERROR_SOURCES, type ClientErrorReport, type ErrorEvent } from "@/domain/error-audit";
import { fail } from "./supabase-repositories";

const COLUMNS = "id, source, area, message, detail, path, user_agent, fingerprint, created_at";
/** Teto de uma leitura: o servidor já limita quantos erros entram por hora. */
const MAX_ROWS = 3000;

const rowSchema = z.object({
  id: z.union([z.number(), z.string()]),
  source: z.enum(ERROR_SOURCES),
  area: z.string(),
  message: z.string(),
  detail: z.string().nullable(),
  path: z.string().nullable(),
  user_agent: z.string().nullable(),
  fingerprint: z.string(),
  created_at: z.string(),
});

function toErrorEvent(raw: unknown): ErrorEvent {
  const row = rowSchema.parse(raw);
  return {
    id: String(row.id),
    source: row.source,
    area: row.area,
    message: row.message,
    detail: row.detail,
    path: row.path,
    userAgent: row.user_agent,
    fingerprint: row.fingerprint,
    createdAt: row.created_at,
  };
}

/** Grava pelo `log_client_error`, que qualquer visitante pode chamar (com limite por hora no servidor). */
export class SupabaseErrorReporter implements ErrorReporter {
  constructor(private readonly client: SupabaseClient) {}

  async report(report: ClientErrorReport): Promise<void> {
    // Sem `fail`: um erro ao gravar o erro não pode virar outro registro.
    const { error } = await this.client.rpc("log_client_error", {
      p_source: report.source,
      p_area: report.area,
      p_message: report.message,
      p_detail: report.detail,
      p_path: report.path,
      p_user_agent: report.userAgent,
    });
    if (error) throw new Error(`log_client_error: ${error.message}`);
  }
}

export class SupabaseErrorAuditRepository implements ErrorAuditRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listSince(sinceIso: string): Promise<ErrorEvent[]> {
    const { data, error } = await this.client
      .from("error_events")
      .select(COLUMNS)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS);
    if (error) fail(error);
    return (data ?? []).map(toErrorEvent);
  }
}
