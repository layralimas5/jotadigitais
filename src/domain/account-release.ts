/** Parâmetro do link exclusivo de uma conta: /contas/<slug>?liberada=<código>. */
export const RELEASE_PARAM = "liberada";

/** Endereço da conta no site; com código, vira o link exclusivo que abre a conta mesmo com a vitrine fechada. */
export function accountUrlOf(siteUrl: string, slug: string, releaseCode: string | null = null): string {
  const url = `${siteUrl.replace(/\/$/, "")}/contas/${slug}`;
  return releaseCode ? `${url}?${RELEASE_PARAM}=${releaseCode}` : url;
}
