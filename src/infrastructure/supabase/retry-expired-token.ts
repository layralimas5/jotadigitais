/** Código do PostgREST para token vencido. */
const JWT_EXPIRED = "PGRST303";
const DATABASE_PATH = "/rest/v1/";

type Fetch = typeof fetch;

/** A parte do login que a nova tentativa usa. */
export interface TokenSource {
  /** Token da sessão guardada. Nulo sem login. */
  current(): Promise<string | null>;
  /** Renova a sessão e devolve o token novo. Nulo se não der para renovar. */
  refresh(): Promise<string | null>;
}

async function isExpiredToken(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return typeof body === "object" && body !== null && "code" in body && body.code === JWT_EXPIRED;
}

/**
 * Computador que dorme no meio de um pedido acorda com o token vencido, e o banco recusa a leitura. Renova a sessão e
 * repete o pedido uma vez. Repetir é seguro também em gravação: o banco recusa o token antes de executar qualquer coisa.
 */
export function retryExpiredToken(tokens: () => TokenSource, send: Fetch = (input, init) => fetch(input, init)): Fetch {
  /** Várias leituras vencem juntas: todas esperam a mesma renovação. */
  let renewing: Promise<string | null> | null = null;

  const renewedToken = async (sent: string): Promise<string | null> => {
    const current = await tokens().current();
    if (current && current !== sent) return current;
    renewing ??= tokens()
      .refresh()
      .finally(() => {
        renewing = null;
      });
    return renewing;
  };

  return async (input, init) => {
    const response = await send(input, init);
    const url = input instanceof Request ? input.url : String(input);
    if (!url.includes(DATABASE_PATH) || !(await isExpiredToken(response))) return response;

    const headers = new Headers(init?.headers);
    const sent = headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const token = await renewedToken(sent);
    if (!token || token === sent) return response;
    headers.set("Authorization", `Bearer ${token}`);
    return send(input, { ...init, headers });
  };
}
