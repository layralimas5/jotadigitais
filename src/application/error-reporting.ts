import { createOutageDetector, isConnectionError, isErrorNoise, type ClientErrorReport, type ErrorEvent } from "@/domain/error-audit";

/** Para onde vão os erros do navegador (o banco, no site de verdade). O container liga na partida. */
export interface ErrorReporter {
  report(report: ClientErrorReport): Promise<void>;
}

/** Lê os erros na aba Auditoria. */
export interface ErrorAuditRepository {
  /** Erros a partir de `sinceIso`, do mais novo para o mais velho. */
  listSince(sinceIso: string): Promise<ErrorEvent[]>;
}

const MAX_PER_PAGE_LOAD = 30;
const MAX_SAME_PER_PAGE_LOAD = 3;
const MESSAGE_MAX = 500;
const DETAIL_MAX = 4000;

let reporter: ErrorReporter | null = null;
let sent = 0;
const sentByMessage = new Map<string, number>();
const confirmsOutage = createOutageDetector();

export function setErrorReporter(next: ErrorReporter): void {
  reporter = next;
}

/** Erro de programação (não um aviso esperado como "senha incorreta"): vale registrar. */
export function isUnexpectedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error instanceof TypeError ||
    error instanceof ReferenceError ||
    error instanceof RangeError ||
    error instanceof SyntaxError ||
    error.name === "ZodError"
  );
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** "/admin/pedidos/123" -> "pedidos"; "/conta/@loja" -> "conta"; "/" -> "início". */
export function areaOfPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] === "admin" ? parts[1] : parts[0];
  return (section ?? (parts[0] === "admin" ? "dashboard" : "início")).slice(0, 60);
}

interface ReportContext {
  /** Onde aconteceu, quando não for a tela aberta (ex.: "banco"). */
  area?: string;
  detail?: string | null;
}

/**
 * Manda o erro para a Auditoria sem atrapalhar quem está usando: falha ao gravar só vai para o console,
 * e cada página manda no máximo 30 erros (3 iguais), para um laço de erro não encher o banco.
 */
export function reportError(error: unknown, context: ReportContext = {}): void {
  if (!reporter || typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  const message = messageOf(error).slice(0, MESSAGE_MAX);
  if (!message || isErrorNoise(message)) return;
  if (isConnectionError(message) && !confirmsOutage(Date.now())) return;
  const same = sentByMessage.get(message) ?? 0;
  if (sent >= MAX_PER_PAGE_LOAD || same >= MAX_SAME_PER_PAGE_LOAD) return;
  sent += 1;
  sentByMessage.set(message, same + 1);

  const { pathname } = window.location;
  const stack = error instanceof Error ? (error.stack ?? null) : null;
  const report: ClientErrorReport = {
    source: pathname.startsWith("/admin") ? "panel" : "site",
    area: context.area ?? areaOfPath(pathname),
    message,
    detail: (context.detail ?? stack)?.slice(0, DETAIL_MAX) ?? null,
    path: pathname.slice(0, 300),
    userAgent: navigator.userAgent.slice(0, 300),
  };
  reporter.report(report).catch((reason: unknown) => console.warn("Não foi possível registrar o erro na Auditoria", reason));
}

/** Só os erros de programação: os avisos esperados (validação, regra de negócio) não entram. */
export function reportIfUnexpected(error: unknown): void {
  if (isUnexpectedError(error)) reportError(error);
}
