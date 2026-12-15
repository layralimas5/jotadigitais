// Confere as correções da aba Auditoria: token vencido renova e repete; oscilação de internet não vira erro.
// Uso: npm run test:error-audit (Node 22.18+ roda TypeScript direto).
import assert from "node:assert/strict";
import { test } from "node:test";
import { createOutageDetector, isConnectionError } from "../src/domain/error-audit.ts";
import { retryExpiredToken } from "../src/infrastructure/supabase/retry-expired-token.ts";

const URL_REST = "https://x.supabase.co/rest/v1/accounts";
const sentWith = (token: string, body?: string): RequestInit => ({ method: body ? "POST" : "GET", body, headers: { Authorization: `Bearer ${token}` } });

/** Servidor de mentira: só aceita o token "novo". */
function fakeServer(code = "PGRST303") {
  const calls: { token: string | null; body: unknown }[] = [];
  const send: typeof fetch = async (_input, init) => {
    const token = new Headers(init?.headers).get("Authorization");
    calls.push({ token, body: init?.body });
    return token === "Bearer novo" ? Response.json([]) : Response.json({ code, message: "JWT expired" }, { status: 401 });
  };
  return { calls, send };
}

test("várias leituras com token vencido: uma renovação só e todas dão certo", async () => {
  const { send } = fakeServer();
  let refreshes = 0;
  const request = retryExpiredToken(() => ({
    current: async () => "velho",
    refresh: async () => {
      refreshes += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return "novo";
    },
  }), send);
  const responses = await Promise.all(Array.from({ length: 7 }, () => request(URL_REST, sentWith("velho"))));
  assert.deepEqual(responses.map((response) => response.status), Array(7).fill(200));
  assert.equal(refreshes, 1);
});

test("sessão já renovada por outra leitura: usa o token guardado e repete o corpo da gravação", async () => {
  const { calls, send } = fakeServer();
  const request = retryExpiredToken(() => ({ current: async () => "novo", refresh: async () => assert.fail("não devia renovar") }), send);
  assert.equal((await request(URL_REST, sentWith("velho", "{}"))).status, 200);
  assert.deepEqual(calls.map((call) => call.body), ["{}", "{}"]);
});

test("sem sessão para renovar, outro erro ou outro serviço: devolve a resposta original, sem repetir", async () => {
  const tokens = () => ({ current: async () => "velho", refresh: async () => null });
  for (const [code, url] of [["PGRST303", URL_REST], ["PGRST301", URL_REST], ["PGRST303", "https://x.supabase.co/auth/v1/token"]] as const) {
    const { calls, send } = fakeServer(code);
    const response = await retryExpiredToken(tokens, send)(url, sentWith("velho"));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, code);
    assert.equal(calls.length, 1);
  }
});

test("queda passageira não confirma; falha que continua confirma", () => {
  const confirms = createOutageDetector();
  assert.deepEqual([0, 100, 7_000, 20_000, 60_000].map(confirms), [false, false, false, true, true]);
  assert.equal(confirms(500_000), false);
});

test("reconhece a falha de conexão de cada navegador", () => {
  for (const message of ["Banco sem código: TypeError: Failed to fetch", "Banco sem código: TypeError: Load failed"]) assert.ok(isConnectionError(message));
  assert.ok(!isConnectionError("Banco PGRST303: JWT expired"));
});
