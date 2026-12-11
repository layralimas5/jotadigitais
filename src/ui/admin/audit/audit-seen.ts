/**
 * Até quando a desenvolvedora já viu os erros neste aparelho: abrir a Auditoria marca tudo como visto;
 * fechar o card só esconde os erros que já chegaram (um erro novo faz o card voltar).
 */
const SEEN_KEY = "jota:audit:seen-at";
const DISMISSED_KEY = "jota:audit:alert-dismissed-at";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    console.error("Não foi possível guardar o que já foi visto na Auditoria", error);
  }
}

export const auditSeenAt = () => read(SEEN_KEY);
export const markAuditSeen = () => write(SEEN_KEY, new Date().toISOString());
export const markAuditAlertDismissed = () => write(DISMISSED_KEY, new Date().toISOString());

/** A partir de quando um erro conta como novo para o card. */
export function auditAlertSince(): string | null {
  const seen = read(SEEN_KEY);
  const dismissed = read(DISMISSED_KEY);
  if (!seen) return dismissed;
  if (!dismissed) return seen;
  return seen > dismissed ? seen : dismissed;
}
