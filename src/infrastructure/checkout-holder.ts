/**
 * Quem é a pessoa na pré-reserva do checkout: um código aleatório guardado neste navegador, sem nada pessoal.
 * Vai no cabeçalho `x-checkout-holder` das chamadas do checkout, e o banco guarda só o hash dele.
 * Todas as abas do navegador usam o mesmo código: é uma pessoa, com um carrinho guardado por vez.
 */
export const CHECKOUT_HOLDER_HEADER = "x-checkout-holder";

const STORAGE_KEY = "jota:checkout-holder";

/** O mesmo formato que o banco aceita (UUID v4). Qualquer outra coisa guardada aqui é trocada por um código novo. */
const HOLDER_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Fica fixo enquanto a página está aberta: a pré-reserva e o pedido saem sempre com o mesmo código. */
let pageToken: string | null = null;

function readStoredToken(): string | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored !== null && HOLDER_TOKEN_PATTERN.test(stored) ? stored : null;
  } catch (error) {
    console.warn("Não deu para ler o código do checkout guardado", error);
    return null;
  }
}

function storeToken(token: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch (error) {
    console.warn("Não deu para guardar o código do checkout; ele vale só nesta página", error);
  }
}

/** `crypto.randomUUID` só existe em HTTPS (e localhost). Sem ele não há código, e o checkout segue sem pré-reserva. */
function createToken(): string | null {
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") return null;
  const token = crypto.randomUUID();
  storeToken(token);
  return token;
}

/** Código desta pessoa: o guardado no navegador ou um novo, criado na primeira vez que ela entra no checkout. */
export function checkoutHolderToken(): string | null {
  pageToken ??= readStoredToken() ?? createToken();
  return pageToken;
}
