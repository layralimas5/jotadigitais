// Aba Auditoria do painel da desenvolvedora: falha das funções do servidor (pagamentos) fica registrada no banco.
// O `record_error_event` limita quantas vezes o mesmo erro entra por hora; falhar ao gravar só vai para o log.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.117.3";

function messageOf(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    const code = "code" in error && typeof error.code === "string" ? ` ${error.code}` : "";
    return `Banco${code}: ${error.message}`;
  }
  return String(error);
}

export async function logServerError(service: SupabaseClient, area: string, error: unknown, detail?: string): Promise<void> {
  const stack = error instanceof Error ? error.stack : undefined;
  const { error: logError } = await service.rpc("record_error_event", {
    p_source: "server",
    p_area: area,
    p_message: messageOf(error),
    p_detail: (detail ?? stack ?? null)?.slice(0, 4000) ?? null,
    p_path: null,
    p_user_agent: null,
  });
  if (logError) console.error("Não foi possível registrar o erro na Auditoria", logError.message);
}
