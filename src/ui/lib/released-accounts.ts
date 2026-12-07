/**
 * Código do link exclusivo de cada conta que a pessoa abriu neste aparelho (pelo slug). Fica guardado para o botão
 * "Comprar" e uma volta mais tarde continuarem liberados; o banco confere o código toda vez.
 */
const STORAGE_KEY = "jd:contas-liberadas";

function readAll(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    // Sem localStorage ou JSON corrompido: só vale o código que veio no link.
    return {};
  }
}

function writeAll(codes: Record<string, string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(codes));
  } catch {
    // Sem localStorage o link continua valendo enquanto o código estiver no endereço.
  }
}

export const storedReleaseCode = (slug: string): string | null => readAll()[slug] ?? null;

export function storeReleaseCode(slug: string, code: string): void {
  writeAll({ ...readAll(), [slug]: code });
}

export function forgetReleaseCode(slug: string): void {
  const { [slug]: _removed, ...rest } = readAll();
  writeAll(rest);
}
