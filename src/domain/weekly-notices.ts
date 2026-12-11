/**
 * Cards que aparecem no painel do Jota conforme o dia da semana (horário de Brasília, seja qual for o fuso do aparelho):
 * - sábado e domingo: aviso de que na segunda o sistema passa por atualização;
 * - segunda: aviso de que o sistema está sendo atualizado e pode ficar lento;
 * - de segunda a sexta, até ele responder: quando chega a próxima remessa de contas e quando abre o carrinho dos alunos.
 */

export type MaintenanceNotice = "heads-up" | "updating";

export const MAINTENANCE_COPY: Record<MaintenanceNotice, { title: string; body: string }> = {
  "heads-up": {
    title: "Na segunda vamos mexer no sistema",
    body: "Na segunda-feira vamos atualizar alguns pontos do sistema e melhorar alguns dados internos.",
  },
  updating: {
    title: "Estamos atualizando o sistema",
    body: "Pode ser que ele fique lento, tenha paciência que logo tudo estará funcionando normalmente.",
  },
};

export interface BrazilDay {
  /** AAAA-MM-DD. */
  date: string;
  /** 0 = domingo ... 6 = sábado. */
  weekday: number;
  /** Segunda-feira da semana, AAAA-MM-DD (a semana vai de segunda a domingo). */
  weekStart: string;
}

const BRAZIL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 86_400_000;

const isoOf = (utcMidnight: number) => new Date(utcMidnight).toISOString().slice(0, 10);

export function brazilDayOf(now: Date): BrazilDay {
  const date = BRAZIL_DATE.format(now);
  const utcMidnight = Date.parse(`${date}T00:00:00Z`);
  const weekday = new Date(utcMidnight).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return { date, weekday, weekStart: isoOf(utcMidnight - daysSinceMonday * DAY_MS) };
}

export function maintenanceNoticeOf(weekday: number): MaintenanceNotice | null {
  if (weekday === 6 || weekday === 0) return "heads-up";
  return weekday === 1 ? "updating" : null;
}

/** O card da remessa aparece de segunda a sexta enquanto a semana ainda não tem resposta. */
export const restockPromptDue = (weekday: number, answeredThisWeek: boolean): boolean =>
  !answeredThisWeek && weekday >= 1 && weekday <= 5;

export const RESTOCK_NOTE_MAX = 500;

export interface RestockAnswer {
  /** AAAA-MM-DD ou null: "ainda não sei". */
  nextBatchOn: string | null;
  cartOpensOn: string | null;
  note: string | null;
}

export interface RestockAnnouncement extends RestockAnswer {
  id: string;
  weekStart: string;
  answeredAt: string;
}

/** "15/12" ou "ainda sem data". */
export const restockDateLabel = (isoDate: string | null): string =>
  isoDate ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}` : "ainda sem data";
