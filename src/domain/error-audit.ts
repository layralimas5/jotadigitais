/**
 * Auditoria (painel da desenvolvedora): erros do site, do painel e das funções do servidor, agrupados por tipo.
 * O servidor junta no mesmo grupo o mesmo erro com números diferentes (ids, códigos, tempos).
 */

export const ERROR_SOURCES = ["site", "panel", "server"] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];

export const ERROR_SOURCE_LABEL: Record<ErrorSource, string> = { site: "Site", panel: "Painel", server: "Servidor" };

export interface ErrorEvent {
  id: string;
  source: ErrorSource;
  /** Tela ou função onde aconteceu ("checkout", "pedidos", "infinitepay"). */
  area: string;
  message: string;
  detail: string | null;
  path: string | null;
  userAgent: string | null;
  fingerprint: string;
  createdAt: string;
}

/** O que o navegador manda: o servidor completa o grupo e a hora. */
export type ClientErrorReport = Pick<ErrorEvent, "area" | "message" | "detail" | "path" | "userAgent"> & {
  source: Exclude<ErrorSource, "server">;
};

export interface ErrorGroup {
  fingerprint: string;
  source: ErrorSource;
  area: string;
  message: string;
  count: number;
  firstAt: string;
  lastAt: string;
  /** A ocorrência mais recente: página, aparelho e detalhe para investigar. */
  latest: ErrorEvent;
  /** Da mais recente para a mais antiga. */
  events: ErrorEvent[];
}

/** Grupos do erro mais recente para o mais antigo. `events` deve vir do mais novo para o mais velho. */
export function groupErrors(events: readonly ErrorEvent[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();
  for (const event of events) {
    const group = groups.get(event.fingerprint);
    if (!group) {
      groups.set(event.fingerprint, {
        fingerprint: event.fingerprint,
        source: event.source,
        area: event.area,
        message: event.message,
        count: 1,
        firstAt: event.createdAt,
        lastAt: event.createdAt,
        latest: event,
        events: [event],
      });
      continue;
    }
    group.count += 1;
    group.events.push(event);
    if (event.createdAt < group.firstAt) group.firstAt = event.createdAt;
    if (event.createdAt > group.lastAt) {
      group.lastAt = event.createdAt;
      group.latest = event;
    }
  }
  return [...groups.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

const BRAZIL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 86_400_000;

export const brazilDateOf = (iso: string | Date) => BRAZIL_DATE.format(typeof iso === "string" ? new Date(iso) : iso);

/** Quantos erros por dia nos últimos `days` dias (horário de Brasília), do mais antigo para hoje. */
export function dailyErrorCounts(events: readonly ErrorEvent[], days: number, now: Date): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const event of events) {
    const date = brazilDateOf(event.createdAt);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  const today = Date.parse(`${brazilDateOf(now)}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(today - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10);
    return { date, count: counts.get(date) ?? 0 };
  });
}

/** Erros novos: os que chegaram depois da última vez que a Auditoria foi aberta. */
export const unseenErrorCount = (events: readonly ErrorEvent[], seenAt: string | null): number =>
  seenAt ? events.filter((event) => event.createdAt > seenAt).length : events.length;

/**
 * Ruído que não é erro do sistema: extensão do navegador, aviso do ResizeObserver,
 * script de outro site sem detalhes, aparelho sem internet.
 */
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /^AbortError/i, /The user aborted a request/i];

export const isErrorNoise = (message: string): boolean => NOISE.some((pattern) => pattern.test(message));

/** Pedido que nem chegou ao servidor: "Failed to fetch" (Chrome), "Load failed" (Safari), "NetworkError" (Firefox). */
export const isConnectionError = (message: string): boolean => /Failed to fetch|Load failed|NetworkError when attempting/i.test(message);

const OUTAGE_CONFIRM_MS = 15_000;
const OUTAGE_WINDOW_MS = 120_000;

/**
 * Separa a oscilação da internet de quem usa (aba fechada, celular que trocou de rede, computador que acordou) de um
 * servidor fora do ar: só confirma quando a conexão falha de novo entre 15 segundos e 2 minutos depois da primeira.
 */
export function createOutageDetector(): (now: number) => boolean {
  let startedAt: number | null = null;
  return (now) => {
    if (startedAt === null || now - startedAt > OUTAGE_WINDOW_MS) {
      startedAt = now;
      return false;
    }
    return now - startedAt >= OUTAGE_CONFIRM_MS;
  };
}
