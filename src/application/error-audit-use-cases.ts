import type { ErrorEvent } from "@/domain/error-audit";
import type { AdminDeps } from "./admin-use-cases";

/** Erros a partir de `sinceIso`, do mais novo para o mais velho (aba Auditoria e card de erro novo). */
export function listErrorEventsSince(deps: AdminDeps, sinceIso: string): Promise<ErrorEvent[]> {
  return deps.errorAudit.listSince(sinceIso);
}
