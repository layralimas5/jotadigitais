/** Atendimento do suporte da desenvolvedora: segunda a sexta, das 07:00 às 12:00 e das 14:00 às 21:00 (horário de Brasília). */
export const SUPPORT_HOURS_LABEL = "segunda a sexta, das 07:00 às 12:00 e das 14:00 às 21:00";

/** Volta do almoço, para o aviso de quem abre o Suporte entre 12:00 e 14:00. */
export const LUNCH_RETURN_LABEL = "14:00";

/** WhatsApp da desenvolvedora, para o que for urgente fora do horário. */
export const DEVELOPER_WHATSAPP = "5527999954123";

const OPENS_AT_HOUR = 7;
const LUNCH_STARTS_AT_HOUR = 12;
const LUNCH_ENDS_AT_HOUR = 14;
const CLOSES_AT_HOUR = 21;

/** Fora do horário: fim de semana, almoço (12:00 às 14:00) ou dia útil antes das 07:00 / a partir das 21:00. */
export type SupportOffHours = "weekend" | "lunch" | "after-hours";

const BRAZIL_CLOCK = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "numeric", hourCycle: "h23" });

/** Situação do atendimento no horário de Brasília, seja qual for o fuso do aparelho. Null: dentro do expediente. */
export function supportOffHoursOf(now: Date): SupportOffHours | null {
  const parts = BRAZIL_CLOCK.formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  if (weekday === "Sat" || weekday === "Sun") return "weekend";
  if (hour >= LUNCH_STARTS_AT_HOUR && hour < LUNCH_ENDS_AT_HOUR) return "lunch";
  return hour < OPENS_AT_HOUR || hour >= CLOSES_AT_HOUR ? "after-hours" : null;
}
