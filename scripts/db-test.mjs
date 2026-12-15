// Testa as migrations do Supabase num Postgres em memória (PGlite), simulando os papéis anon,
// authenticated e admin. Uso: npm run db:test
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";
import { currentLegalDocuments } from "./legal-hashes.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MIGRATIONS_DIR = join(ROOT, "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const STRANGER_ID = "00000000-0000-0000-0000-00000000b002";
/** Sessão aberta de cada usuário: is_admin confere a sessão do token (session_id) em auth.sessions. */
const SESSION_OF = {
  [ADMIN_ID]: "00000000-0000-0000-0000-0000000005a1",
  [STRANGER_ID]: "00000000-0000-0000-0000-0000000005b2",
};

const db = new PGlite({ extensions: { pgcrypto } });
/** Aceite da versão atual dos Termos e da Política, como o checkout manda. */
let CONSENT = "";
let failures = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  ok  ${message}`);
  } else {
    failures += 1;
    console.error(`  FALHOU  ${message}`);
  }
}

/**
 * Roda `fn` como o papel indicado, com o token de `userId`. `aal` e `sessionId` simulam a verificação em duas etapas
 * e a sessão do token; `ip` e `forwardedFor` simulam os cabeçalhos que chegam ao PostgREST.
 */
async function as(role, userId, fn, { aal = "aal1", sessionId, ip, forwardedFor } = {}) {
  const claims = userId ? JSON.stringify({ sub: userId, aal, session_id: sessionId ?? SESSION_OF[userId] }) : "";
  const headers = {};
  if (ip) headers["cf-connecting-ip"] = ip;
  if (forwardedFor) headers["x-forwarded-for"] = forwardedFor;
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', $3, false)`,
    [userId ?? "", claims, Object.keys(headers).length > 0 ? JSON.stringify(headers) : ""],
  );
  if (role !== "postgres") await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

async function rejects(fn, pattern) {
  try {
    await fn();
    return false;
  } catch (error) {
    return pattern.test(String(error.message));
  }
}

const tiktokStats = JSON.stringify({ likes: 2123, following: 0 });
const youtubeStats = JSON.stringify({ views: 120000, videos: 40, watchHours: 4100, monetized: true });

async function main() {
  const legal = Object.fromEntries((await currentLegalDocuments()).map((doc) => [doc.slug, doc]));
  CONSENT = `'${legal.terms.version}', '${legal.terms.sha256}', '${legal.privacy.version}', '${legal.privacy.sha256}'`;
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  console.log("migrations aplicadas");

  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${STRANGER_ID}', 'x@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id, ip) values ('${SESSION_OF[ADMIN_ID]}', '${ADMIN_ID}', '203.0.113.1'), ('${SESSION_OF[STRANGER_ID]}', '${STRANGER_ID}', null);
  `);

  // Só depende dos usuários: roda cedo, antes das checagens de pedido.
  await pricingRuleChecks();

  console.log("\ncontas");
  const created = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
       values ('achadinhos-da-bia', 'tiktok', 'Achadinhos da Bia', '@achadinhos.dabia', 1259, 37000, $1),
              ('canal-receitas', 'youtube', 'Canal Receitas', '@canalreceitas', 5400, 150000, $2)
       returning id, slug`,
      [tiktokStats, youtubeStats],
    ),
  );
  check(created.rows.length === 2, "admin cadastra contas de redes diferentes");
  const tiktokId = created.rows[0].id;
  const youtubeId = created.rows[1].id;

  check(
    await rejects(
      () =>
        as("authenticated", ADMIN_ID, () =>
          db.query(
            `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
             values ('sem-dados', 'youtube', 'Sem Dados', '@semdados', 10, 1000, $1)`,
            [tiktokStats],
          ),
        ),
      /stats_match_platform/,
    ),
    "banco recusa conta do YouTube com dados de TikTok",
  );

  check(
    await rejects(
      () =>
        as("anon", null, () =>
          db.query(
            `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
             values ('invasor', 'tiktok', 'Invasor', '@invasor', 1, 1000, $1)`,
            [tiktokStats],
          ),
        ),
      /row-level security|permission denied/,
    ),
    "visitante não cadastra conta",
  );

  const strangerUpdate = await as("authenticated", STRANGER_ID, () =>
    db.query(`update public.accounts set price_cents = 100 where id = $1 returning id`, [tiktokId]),
  );
  check(strangerUpdate.rows.length === 0, "usuário logado que não é admin não altera conta");

  const publicAccounts = await as("anon", null, () => db.query(`select slug, stats from public.accounts`));
  check(publicAccounts.rows.length === 2, "visitante lê a vitrine");

  console.log("\ndepoimentos");
  const published = await as("anon", null, () => db.query(`select id from public.testimonials`));
  check(published.rows.length === 6, "visitante vê os 6 depoimentos publicados");
  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.testimonials set published = false where position = 0`),
  );
  const afterHide = await as("anon", null, () => db.query(`select id from public.testimonials`));
  check(afterHide.rows.length === 5, "depoimento despublicado some do site");
  const adminSees = await as("authenticated", ADMIN_ID, () => db.query(`select id from public.testimonials`));
  check(adminSees.rows.length === 6, "admin continua vendo o despublicado");

  console.log("\npedidos");
  const placed = await as("anon", null, () =>
    db.query(`select public.place_order($1, 'Maria Silva', 'Maria@Exemplo.com', '(11) 91234-5678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT}) as data`, [
      tiktokId,
    ]),
  );
  const order = placed.rows[0].data;
  check(/^JD-[A-Z0-9]{6}$/.test(order.code), `pedido criado com código ${order.code}`);
  check(order.customer_email === "ma***@exemplo.com", "e-mail volta mascarado para o público");

  const reserved = await db.query(`select status, reserved_until from public.accounts where id = $1`, [tiktokId]);
  check(reserved.rows[0].status === "reserved" && reserved.rows[0].reserved_until, "conta fica reservada com prazo");

  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, 'Outro Cliente', 'outro@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'card', ${CONSENT})`, [tiktokId])),
      /account_unavailable/,
    ),
    "segunda compra da mesma conta é recusada",
  );

  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, 'Ab', 'x@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT})`, [youtubeId])),
      /invalid_name/,
    ),
    "servidor valida o nome",
  );
  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, 'Nome Ok', 'sem-arroba', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT})`, [youtubeId])),
      /invalid_email/,
    ),
    "servidor valida o e-mail",
  );
  const placeYoutube = (whatsapp, document, birthDate, city, state) =>
    as("anon", null, () =>
      db.query(`select public.place_order($1, 'Nome Ok', 'ficha@exemplo.com', $2, $3, $4, '', $5, $6, 'pix', ${CONSENT})`, [
        youtubeId,
        whatsapp,
        document,
        birthDate,
        city,
        state,
      ]),
    );
  check(await rejects(() => placeYoutube("", "52998224725", "1990-05-10", "Natal", "RN"), /invalid_whatsapp/), "checkout exige WhatsApp");
  check(await rejects(() => placeYoutube("11912345678", "12345678900", "1990-05-10", "Natal", "RN"), /invalid_document/), "servidor recusa CPF com dígito errado");
  check(await rejects(() => placeYoutube("11912345678", "11222333000181", "2015-01-01", "Natal", "RN"), /invalid_birth_date/), "menor de 18 anos não compra");
  check(await rejects(() => placeYoutube("11912345678", "11222333000181", "1990-05-10", "X", "RN"), /invalid_city/), "cidade informada com uma letra só é recusada");
  check(await rejects(() => placeYoutube("11912345678", "11222333000181", "1990-05-10", "Natal", "XX"), /invalid_state/), "checkout exige UF válida");
  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, 'Maria Silva', 'maria@exemplo.com', '11912345678', 'pix')`, [youtubeId])),
      /function .* does not exist/,
    ),
    "versão antiga do checkout, sem ficha, não existe mais",
  );
  const sheet = await as("authenticated", ADMIN_ID, () =>
    db.query(`select o.customer_document_plain as customer_document, customer_birth_date::text as birth, customer_state from public.orders o where code = $1`, [order.code]),
  );
  check(
    sheet.rows[0]?.customer_document === "52998224725" && sheet.rows[0]?.birth === "1990-05-10" && sheet.rows[0]?.customer_state === "RN",
    "admin lê a ficha do checkout, com o CPF só em números",
  );

  const anonOrders = await as("anon", null, () =>
    rejects(() => db.query(`select * from public.orders`), /permission denied|row-level/).then(async (denied) => {
      if (denied) return 0;
      const rows = await db.query(`select * from public.orders`);
      return rows.rows.length;
    }),
  );
  check(anonOrders === 0, "visitante não lista pedidos");

  const lookup = await as("anon", null, () => db.query(`select public.get_order($1) as data`, [order.code.toLowerCase()]));
  check(lookup.rows[0].data?.code === order.code, "página do pedido encontra pelo código");
  check(lookup.rows[0].data?.customer_document === undefined, "página pública do pedido não mostra a ficha");

  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.generate_order_code()`)),
      /permission denied/,
    ),
    "função interna não fica exposta",
  );

  console.log("\nreserva vencida");
  // Simula o relógio passando do prazo (na vida real ninguém atualiza a linha: o tempo só passa). Passa também da
  // folga de checkout_grace_minutes(), em que a conta ainda espera o Pix pago no último segundo.
  const pastGrace = `now() - make_interval(mins => public.checkout_grace_minutes() + 1)`;
  await db.exec(`alter table public.accounts disable trigger accounts_normalize_reservation`);
  await db.query(`update public.accounts set reserved_until = ${pastGrace} where id = $1`, [tiktokId]);
  await db.exec(`alter table public.accounts enable trigger accounts_normalize_reservation`);
  await db.query(`update public.orders set expires_at = ${pastGrace} where code = $1`, [order.code]);
  const retaken = await as("anon", null, () =>
    db.query(`select public.place_order($1, 'Joana Lima', 'joana@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'card', ${CONSENT}) as data`, [tiktokId]),
  );
  check(Boolean(retaken.rows[0].data.code), "conta com reserva vencida volta a ser vendável");
  const oldOrder = await db.query(`select status from public.orders where code = $1`, [order.code]);
  check(oldOrder.rows[0].status === "canceled", "pedido antigo sem pagamento é cancelado");

  console.log("\npainel de pedidos");
  const secondCode = retaken.rows[0].data.code;
  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.orders set status = 'paid' where code = $1`, [secondCode]),
  );
  let account = await db.query(`select status, reserved_until from public.accounts where id = $1`, [tiktokId]);
  check(account.rows[0].status === "reserved" && account.rows[0].reserved_until === null, "pago: conta reservada sem prazo");

  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.orders set status = 'delivered' where code = $1`, [secondCode]),
  );
  account = await db.query(`select status from public.accounts where id = $1`, [tiktokId]);
  check(account.rows[0].status === "sold", "entregue: conta vendida");

  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'paid' where code = $1`, [secondCode])),
      /invalid_transition/,
    ),
    "transição inválida é recusada",
  );

  const third = await as("anon", null, () =>
    db.query(`select public.place_order($1, 'Carlos Souza', 'carlos@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT}) as data`, [youtubeId]),
  );
  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.orders set status = 'canceled' where code = $1`, [third.rows[0].data.code]),
  );
  account = await db.query(`select status, reserved_until from public.accounts where id = $1`, [youtubeId]);
  check(account.rows[0].status === "available", "cancelado: conta volta para a vitrine");

  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.accounts set status = 'reserved', reserved_until = now() - interval '1 hour' where id = $1`, [youtubeId]),
  );
  account = await db.query(`select status, reserved_until from public.accounts where id = $1`, [youtubeId]);
  check(account.rows[0].status === "reserved" && account.rows[0].reserved_until === null, "reserva manual fica sem prazo");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set status = 'available' where id = $1`, [youtubeId]));

  const strangerOrders = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.orders`));
  check(strangerOrders.rows.length === 0, "usuário que não é admin não vê pedidos");

  console.log("\nlimite de pedidos abertos");
  const extra = [];
  for (let index = 0; index < 3; index += 1) {
    const slug = `extra-${index}`;
    const row = await as("authenticated", ADMIN_ID, () =>
      db.query(
        `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
         values ($1, 'tiktok', 'Conta Extra', '@extra${index}', 1000, 37000, $2) returning id`,
        [slug, tiktokStats],
      ),
    );
    extra.push(row.rows[0].id);
  }
  await as("anon", null, () => db.query(`select public.place_order($1, 'Spam Teste', 'spam@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT})`, [extra[0]]));
  await as("anon", null, () => db.query(`select public.place_order($1, 'Spam Teste', 'spam@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT})`, [extra[1]]));
  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, 'Spam Teste', 'spam@exemplo.com', '11912345678', '529.982.247-25', '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT})`, [extra[2]])),
      /too_many_open_orders/,
    ),
    "terceiro pedido aberto do mesmo e-mail é barrado",
  );

  console.log("\nconfigurações da loja");
  const settings = await as("anon", null, () => db.query(`select instagram_handle, guarantee_days from public.store_settings`));
  check(settings.rows.length === 1 && settings.rows[0].guarantee_days === 7, "visitante lê a linha única de configurações");

  const strangerSettings = await as("authenticated", STRANGER_ID, () =>
    db.query(`update public.store_settings set guarantee_days = 30 returning id`),
  );
  check(strangerSettings.rows.length === 0, "usuário que não é admin não altera as configurações");

  const adminSettings = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.store_settings set whatsapp_number = '5511912345678', guarantee_days = 15 returning guarantee_days`),
  );
  check(adminSettings.rows[0]?.guarantee_days === 15, "admin altera as configurações");

  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.store_settings set whatsapp_number = '123'`)),
      /check constraint/,
    ),
    "banco recusa WhatsApp sem DDI e DDD",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.store_settings (id) values (false)`)),
      /permission denied|row-level security|check constraint/,
    ),
    "não dá para criar uma segunda linha",
  );

  const soldTotal = async () => (await as("anon", null, () => db.query(`select public.sold_accounts_total() as n`))).rows[0].n;
  check((await soldTotal()) >= 3043, "contador de vendidas parte do total do Jota");
  const reset = await as("authenticated", ADMIN_ID, () => db.query(`select public.set_sold_accounts_total(5000) as n`));
  check(reset.rows[0].n === 5000 && (await soldTotal()) === 5000, "Jota corrige o total pelo painel");
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.set_sold_accounts_total(1)`)), /permission denied/),
    "visitante não mexe no contador",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.set_sold_accounts_total(1)`)), /forbidden/),
    "quem não é da equipe não mexe no contador",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.set_sold_accounts_total(-1)`)), /invalid_total/),
    "total negativo é recusado",
  );
  const soldAccount = await newAccount("contador-vendida");
  const soldOrder = (await placeAs(soldAccount, { email: "contador@exemplo.com", whatsapp: "11933334444", document: "11444777000161" }, {}, 10)).rows[0].data;
  check((await soldTotal()) === 5000, "pedido esperando pagamento não conta como vendido");
  await db.query(`update public.orders set status = 'paid' where code = $1`, [soldOrder.code]);
  check((await soldTotal()) === 5001, "conta paga soma no contador");
  await db.query(`update public.orders set status = 'delivered' where code = $1`, [soldOrder.code]);
  check((await soldTotal()) === 5001, "entregar a mesma conta não conta de novo");

  console.log("\ncrm");
  const lead = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.leads (name, whatsapp, instagram, source, interest, budget_cents, next_follow_up)
       values ('Paula Reis', '11912345678', '@paula.reis', 'instagram', 'tiktok', 40000, current_date) returning id, stage`,
    ),
  );
  check(lead.rows[0]?.stage === "new", "admin cadastra lead, que entra como novo contato");

  const anonLeads = await as("anon", null, () =>
    rejects(() => db.query(`select id from public.leads`), /permission denied|row-level/).then(async (denied) => {
      if (denied) return 0;
      return (await db.query(`select id from public.leads`)).rows.length;
    }),
  );
  check(anonLeads === 0, "visitante não enxerga o CRM");

  const strangerLeads = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.leads`));
  check(strangerLeads.rows.length === 0, "usuário que não é admin não enxerga o CRM");

  const moved = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.leads set stage = 'negotiating' where id = $1 returning stage`, [lead.rows[0].id]),
  );
  check(moved.rows[0]?.stage === "negotiating", "admin move o lead de etapa");

  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.leads (name, whatsapp) values ('Sem Numero', '12')`)),
      /check constraint/,
    ),
    "banco recusa WhatsApp curto demais",
  );

  console.log("\nclientes");
  const customer = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.customers (name, email, whatsapp) values ('Ana Lima', 'Ana@Exemplo.com', '11977776666') returning id`),
  );
  check(customer.rows.length === 1, "admin cadastra cliente");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.customers (name, email) values ('Outra Ana', 'ana@exemplo.com')`)),
      /duplicate key|unique/,
    ),
    "e-mail repetido é recusado, sem diferenciar maiúscula",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.customers (name) values ('Sem Contato')`)),
      /customers_has_contact/,
    ),
    "cliente precisa de pelo menos um contato",
  );
  const anonCustomers = await as("anon", null, () =>
    rejects(() => db.query(`select id from public.customers`), /permission denied|row-level/).then(async (denied) => {
      if (denied) return 0;
      return (await db.query(`select id from public.customers`)).rows.length;
    }),
  );
  check(anonCustomers === 0, "visitante não enxerga clientes");
  const strangerCustomers = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.customers`));
  check(strangerCustomers.rows.length === 0, "usuário que não é admin não enxerga clientes");

  console.log("\nmensagens da automação");
  await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.message_templates (key, body) values ('order_received', 'Olá, {nome}!')
              on conflict (key) do update set body = excluded.body`),
  );
  const templates = await as("authenticated", ADMIN_ID, () => db.query(`select body from public.message_templates`));
  check(templates.rows[0]?.body === "Olá, {nome}!", "admin salva modelo de mensagem");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.message_templates (key, body) values ('inventado', 'x')`)),
      /check constraint/,
    ),
    "modelo com chave desconhecida é recusado",
  );
  const strangerTemplates = await as("authenticated", STRANGER_ID, () => db.query(`select key from public.message_templates`));
  check(strangerTemplates.rows.length === 0, "usuário que não é admin não lê os modelos");

  console.log("\nfoto da conta");
  const withAvatar = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.accounts set avatar_url = 'https://exemplo.com/foto.webp' where id = $1 returning avatar_url`, [youtubeId]),
  );
  check(withAvatar.rows[0]?.avatar_url === "https://exemplo.com/foto.webp", "admin coloca a foto de perfil da conta");

  console.log("\npreferências do painel");
  await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.admin_preferences (key, value) values ('crm_stage_order', '["lost","new"]')
              on conflict (key) do update set value = excluded.value`),
  );
  const preference = await as("authenticated", ADMIN_ID, () => db.query(`select value from public.admin_preferences`));
  check(Array.isArray(preference.rows[0]?.value), "admin salva a ordem das colunas do CRM");
  const strangerPreferences = await as("authenticated", STRANGER_ID, () => db.query(`select key from public.admin_preferences`));
  check(strangerPreferences.rows.length === 0, "usuário que não é admin não lê as preferências");

  console.log("\nfinanceiro");
  const expense = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.expenses (description, category, amount_cents, spent_on)
       values ('Compra da conta @extra0', 'account_purchase', 15000, current_date) returning id`,
    ),
  );
  check(expense.rows.length === 1, "admin lança despesa");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.expenses (description, amount_cents) values ('Zerada', 0)`)),
      /check constraint/,
    ),
    "despesa sem valor é recusada",
  );
  const anonExpenses = await as("anon", null, () =>
    rejects(() => db.query(`select id from public.expenses`), /permission denied|row-level/).then(async (denied) => {
      if (denied) return 0;
      return (await db.query(`select id from public.expenses`)).rows.length;
    }),
  );
  check(anonExpenses === 0, "visitante não enxerga o financeiro");
  const strangerExpenses = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.expenses`));
  check(strangerExpenses.rows.length === 0, "usuário que não é admin não enxerga o financeiro");

  console.log("\nparceiros");
  const partner = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.partners (name, whatsapp, pix_key, commission_percent)
       values ('Fornecedor Teste', '11912345678', 'chave@pix.com', 30) returning id`,
    ),
  );
  const partnerId = partner.rows[0]?.id;
  check(Boolean(partnerId), "admin cadastra parceiro");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.partners (name, commission_percent) values ('Demais', 120)`)),
      /check constraint/,
    ),
    "comissão acima de 100% é recusada",
  );
  const anonPartners = await as("anon", null, () =>
    rejects(() => db.query(`select id from public.partners`), /permission denied|row-level/).then(async (denied) => {
      if (denied) return 0;
      return (await db.query(`select id from public.partners`)).rows.length;
    }),
  );
  check(anonPartners === 0, "visitante não enxerga parceiros");
  const strangerPartners = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.partners`));
  check(strangerPartners.rows.length === 0, "usuário que não é admin não enxerga parceiros");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set partner_id = $1 where id = $2`, [partnerId, youtubeId]));
  await as("authenticated", ADMIN_ID, () => db.query(`delete from public.partners where id = $1`, [partnerId]));
  const unlinked = await db.query(`select partner_id from public.accounts where id = $1`, [youtubeId]);
  check(unlinked.rows[0]?.partner_id === null, "apagar o parceiro deixa a conta como da loja");

  console.log("\nfinalizados");
  const delivered = await db.query(`select delivered_at from public.orders where status = 'delivered'`);
  check(
    delivered.rows.length > 0 && delivered.rows.every((row) => row.delivered_at !== null),
    "pedido entregue guarda a data da entrega",
  );

  console.log("\nusuários");
  const users = await as("authenticated", ADMIN_ID, () => db.query(`select * from public.list_admin_users()`));
  check(users.rows.length === 1 && users.rows[0]?.email === "jota@exemplo.com", "admin lista os usuários com e-mail");
  check(users.rows[0]?.role === "admin", "usuário novo entra com o papel de admin");
  const roleUpdate = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.admin_users set role = 'developer' where user_id = '${ADMIN_ID}' returning role`),
  );
  check(roleUpdate.rows.length === 0, "ninguém troca o próprio papel pelo painel");
  check(
    await rejects(() => db.query(`update public.admin_users set role = 'dono' where user_id = '${ADMIN_ID}'`), /check constraint/),
    "papel fora de admin e developer é barrado pelo banco",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select * from public.list_admin_users()`)), /forbidden/),
    "usuário que não é admin não lista os usuários",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.list_admin_users()`)), /permission denied/),
    "visitante não lista os usuários",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.admin_users (user_id) values ($1)`, [STRANGER_ID])),
      /row-level security|permission denied/,
    ),
    "ninguém vira admin pelo painel sem passar pela função do servidor",
  );

  console.log("\nlink do perfil e oferta");
  const linked = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `update public.accounts set profile_url = 'https://www.tiktok.com/@achadinhos.dabia', stats_synced_at = now()
       where id = $1 returning profile_url`,
      [tiktokId],
    ),
  );
  check(linked.rows[0]?.profile_url === "https://www.tiktok.com/@achadinhos.dabia", "admin salva o link do perfil");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set profile_url = 'javascript:alert(1)' where id = $1`, [tiktokId])),
      /check constraint/,
    ),
    "link que não começa com https:// é recusado",
  );
  const offer = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.message_templates (key, body) values ('account_offer', 'Oi, {nome}! {conta}') returning key`),
  );
  check(offer.rows[0]?.key === "account_offer", "admin salva o modelo de oferta de conta");

  console.log("\nnotificações");
  const orderNotices = await as("authenticated", ADMIN_ID, () =>
    db.query(`select title, body, link from public.notifications where kind = 'order' order by created_at`),
  );
  check(
    orderNotices.rows.length > 0 && orderNotices.rows[0].title.startsWith("Novo pedido JD-") && /R\$ \d+,\d{2}/.test(orderNotices.rows[0].body),
    "pedido novo vira notificação com o valor",
  );
  const news = await as("authenticated", ADMIN_ID, () => db.query(`select id from public.notifications where kind = 'news'`));
  check(news.rows.length === 3, "novidades do sistema entram pela migration");
  const strangerNotices = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.notifications`));
  check(strangerNotices.rows.length === 0, "usuário que não é admin não lê notificações");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.notifications (kind, title) values ('news', 'Falsa')`)),
      /permission denied|row-level security/,
    ),
    "ninguém cria notificação pelo painel",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.notifications (kind, title, link) values ('news', 'x', 'https://golpe.com')`)),
      /permission denied|row-level security|check constraint/,
    ),
    "notificação não leva para fora do painel",
  );
  await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.notification_dismissals (key) values ('notification:abc'), ('reminder:followups:2026-10-15')`),
  );
  const mine = await as("authenticated", ADMIN_ID, () => db.query(`select key from public.notification_dismissals`));
  check(mine.rows.length === 2, "admin apaga notificações para si");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.notification_dismissals (user_id, key) values ($1, 'x')`, [STRANGER_ID])),
      /row-level security/,
    ),
    "ninguém apaga notificação no nome de outro usuário",
  );
  const calendarPref = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.admin_preferences (key, value) values ('google_calendar', '{"email":"jota@gmail.com"}') returning key`),
  );
  check(calendarPref.rows[0]?.key === "google_calendar", "admin guarda a conta Google ligada");

  console.log("\nperfil");
  await as("authenticated", ADMIN_ID, () => db.query(`select public.update_my_profile('  Jota Digitais  ')`));
  const profile = await db.query(`select name from public.admin_users where user_id = '${ADMIN_ID}'`);
  check(profile.rows[0]?.name === "Jota Digitais", "admin muda o próprio nome, sem espaços nas pontas");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.update_my_profile('Intruso')`)), /forbidden/),
    "usuário que não é admin não usa a função de perfil",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.update_my_profile('Visitante')`)), /permission denied/),
    "visitante não chama a função de perfil",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.update_my_profile('J')`)), /check constraint/),
    "nome com menos de 2 letras é barrado pelo banco",
  );

  console.log("\nreceitas");
  const revenue = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.revenues (description, category, amount_cents, received_on, payment_method)
      values ('Venda por fora', 'account_sale', 45000, '2026-10-20', 'pix') returning id`),
  );
  check(revenue.rows.length === 1, "admin lança receita");
  const strangerRevenues = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.revenues`));
  check(strangerRevenues.rows.length === 0, "usuário que não é admin não vê receitas");
  check(
    await rejects(() => as("anon", null, () => db.query(`select id from public.revenues`)), /permission denied/),
    "visitante não lê receitas",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.revenues (description, amount_cents) values ('Zero', 0)`)),
      /check constraint/,
    ),
    "receita de valor zero é barrada",
  );

  console.log("\ntextos do site");
  await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.site_content (id, content) values (true, '{"hero":{"title":"Novo título"}}')`),
  );
  const publicCopy = await as("anon", null, () => db.query(`select content->'hero'->>'title' as title from public.site_content`));
  check(publicCopy.rows[0]?.title === "Novo título", "visitante lê os textos do site");
  check(
    await rejects(() => as("anon", null, () => db.query(`update public.site_content set content = '{}'`)), /permission denied/),
    "visitante não altera os textos",
  );
  const strangerCopy = await as("authenticated", STRANGER_ID, () =>
    db.query(`update public.site_content set content = '{"hacked":true}' returning id`),
  );
  check(strangerCopy.rows.length === 0, "usuário que não é admin não altera os textos");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.site_content (id, content) values (false, '{}')`)),
      /check constraint/,
    ),
    "só existe uma linha de textos",
  );

  console.log("\nimagens");
  check(
    await rejects(
      () => as("anon", null, () => db.query(`insert into storage.objects (bucket_id, name) values ('media', 'x.webp')`)),
      /row-level security/,
    ),
    "visitante não sobe imagem",
  );
  const upload = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into storage.objects (bucket_id, name) values ('media', 'testimonials/a.webp') returning id`),
  );
  check(upload.rows.length === 1, "admin sobe imagem");

  await lgpdChecks(legal);
  await securityChecks();
  await emailVaultChecks();
  await referralChecks();
  await splitPaymentChecks();
  await checkoutWithoutEmailChecks();
  await cardInstallmentChecks();
  await couponChecks();
  await cartChecks();
  await accountCountryChecks();
  await partnerTagChecks();
  await referralPayoutChecks();
  await c6PixChecks();
  await accountMockupChecks();
  await supportChecks();
  await helperChecks();
  await legalEditingChecks();
  await supportForwardChecks();
  await supportPriorityChecks();
  await webPushChecks();
  await deliveryMessageChecks();
  await whatsappDeliveryChecks();
  await whatsappAiChecks();
  await whatsappSafeguardChecks();
  await whatsappFollowUpChecks();
  await whatsappFlowChecks();
  await supportMergeChecks();
  await tagColorChecks();
  await affiliateChecks();
  await affiliateV3Checks();
  await refundChecks();
  await creditRefundChecks();
  await siteFeedbackChecks();

  console.log(failures === 0 ? "\nTudo certo." : `\n${failures} verificação(ões) falharam.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

async function lgpdChecks(legal) {
  console.log("\nlgpd: aceite");
  const published = await db.query(`select slug, version, sha256 from public.legal_documents order by published_at desc, version desc`);
  for (const slug of ["terms", "privacy"]) {
    const latest = published.rows.find((row) => row.slug === slug);
    check(
      latest?.version === legal[slug].version && latest?.sha256 === legal[slug].sha256,
      `migration tem a versão atual de ${slug} (rode node scripts/legal-hashes.mjs se o texto mudou)`,
    );
  }

  const account = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ('conta-lgpd', 'tiktok', 'Conta LGPD', '@contalgpd', 1000, 50000, $1) returning id`,
    [tiktokStats],
  );
  const accountId = account.rows[0].id;
  const ficha = `'Ana Paula Souza', 'anapaula@lgpd.com.br', '11955554444', '111.444.777-35', '1990-05-10', '@anapaula', 'Natal', 'RN', 'pix'`;
  const staleHash = "0".repeat(64);
  check(
    await rejects(
      () => as("anon", null, () => db.query(`select public.place_order($1, ${ficha}, '${legal.terms.version}', '${staleHash}', '${legal.privacy.version}', '${legal.privacy.sha256}')`, [accountId])),
      /outdated_legal_documents/,
    ),
    "checkout recusa aceite de texto diferente do publicado",
  );
  const anaOrder = (await as("anon", null, () => db.query(`select public.place_order($1, ${ficha}, ${CONSENT}) as data`, [accountId]))).rows[0].data;
  check(anaOrder.customer_name === "Ana", "página pública do pedido mostra só o primeiro nome");

  const consents = await as("authenticated", ADMIN_ID, () =>
    db.query(`select r.document_slug, r.document_sha256 from public.consent_records r join public.orders o on o.id = r.order_id where o.code = $1`, [anaOrder.code]),
  );
  check(consents.rows.length === 2, "pedido grava o aceite dos Termos e da Política");
  check(consents.rows.every((row) => row.document_sha256 === legal[row.document_slug].sha256), "aceite guarda o hash do documento");
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.consent_records`)), /permission denied/),
    "visitante não lê provas de aceite",
  );
  const strangerConsents = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.consent_records`));
  check(strangerConsents.rows.length === 0, "usuário que não é admin não lê provas de aceite");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`delete from public.consent_records`)), /permission denied/),
    "nem o admin apaga prova de aceite",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.create_order($1, ${ficha})`, [accountId])), /permission denied/),
    "etapa interna do pedido, sem aceite, não fica exposta",
  );

  console.log("\nlgpd: meus dados");
  const wrong = await as("anon", null, () => db.query(`select public.privacy_lookup('anapaula@lgpd.com.br', 'JD-AAAAAA') as data`));
  check(wrong.rows[0].data === null, "código errado não mostra nada");
  const mine = (await as("anon", null, () => db.query(`select public.privacy_lookup(' ANAPAULA@lgpd.com.br ', $1) as data`, [anaOrder.code.toLowerCase()]))).rows[0].data;
  check(mine?.orders?.[0]?.customer_document === "11144477735", "titular vê a própria ficha completa");
  check(mine?.consents?.length === 2, "titular vê os próprios aceites");

  const opened = (await as("anon", null, () =>
    db.query(`select public.privacy_request('anapaula@lgpd.com.br', $1, 'access', 'Quero meus dados') as data`, [anaOrder.code]),
  )).rows[0].data;
  check(/^LGPD-[A-Z0-9]{8}$/.test(opened?.protocol ?? ""), `solicitação gera protocolo ${opened?.protocol}`);
  const denied = (await as("anon", null, () =>
    db.query(`select public.privacy_request('outra@exemplo.com', $1, 'access', null) as data`, [anaOrder.code]),
  )).rows[0].data;
  check(denied === null, "outra pessoa não abre solicitação no pedido alheio");
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.data_requests`)), /permission denied/),
    "visitante não lista solicitações",
  );
  const bell = await as("authenticated", ADMIN_ID, () => db.query(`select link from public.notifications where kind = 'privacy'`));
  check(bell.rows[0]?.link === "/admin/privacidade", "solicitação avisa no sininho");

  const due = await as("authenticated", ADMIN_ID, () =>
    db.query(`select extract(day from due_at - created_at)::int as days from public.data_requests where protocol = $1`, [opened.protocol]),
  );
  check(due.rows[0]?.days === 15, "prazo de resposta de 15 dias");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.data_requests set status = 'rejected' where protocol = $1`, [opened.protocol])),
      /rejected_needs_reason/,
    ),
    "recusa exige motivo",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.data_requests set email = 'x@x.com' where protocol = $1`, [opened.protocol])),
      /permission denied/,
    ),
    "painel não muda o conteúdo da solicitação",
  );
  const answered = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.data_requests set status = 'done', response = 'Enviado.' where protocol = $1 returning resolved_at`, [opened.protocol]),
  );
  check(answered.rows[0]?.resolved_at, "resposta marca a data de conclusão");
  const strangerAnswer = await as("authenticated", STRANGER_ID, () =>
    db.query(`update public.data_requests set status = 'open' returning id`),
  );
  check(strangerAnswer.rows.length === 0, "usuário que não é admin não responde solicitação");

  for (let attempt = 0; attempt < 10; attempt += 1) {
    await as("anon", null, () => db.query(`select public.privacy_lookup('robo@exemplo.com', 'JD-ZZZZZZ')`));
  }
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.privacy_lookup('robo@exemplo.com', 'JD-ZZZZZZ')`)), /too_many_attempts/),
    "Meus dados trava depois de 10 tentativas por hora",
  );

  console.log("\nlgpd: anonimização e retenção");
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.anonymize_data_subject('anapaula@lgpd.com.br')`)), /permission denied/),
    "visitante não anonimiza",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.anonymize_data_subject('anapaula@lgpd.com.br')`)), /forbidden/),
    "usuário que não é admin não anonimiza",
  );
  await as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'canceled' where code = $1`, [anaOrder.code]));
  await db.query(`insert into public.customers (name, email, whatsapp) values ('Ana Paula', 'anapaula@lgpd.com.br', '11912345678')`);
  const result = (await as("authenticated", ADMIN_ID, () => db.query(`select public.anonymize_data_subject('anapaula@lgpd.com.br') as data`))).rows[0].data;
  check(result.anonymized_orders === 1 && result.kept_orders === 0 && result.deleted_customers === 1, "pedido cancelado é anonimizado e o cadastro some");
  const after = await db.query(
    `select customer_name, customer_document, customer_document_encrypted, customer_document_hash, customer_instagram from public.orders where code = $1`,
    [anaOrder.code],
  );
  check(
    after.rows[0].customer_name === "Titular anonimizado" &&
      after.rows[0].customer_document === null &&
      after.rows[0].customer_document_encrypted === null &&
      after.rows[0].customer_document_hash === null &&
      after.rows[0].customer_instagram === null,
    "pedido anonimizado não identifica mais a pessoa",
  );
  const keptProof = await db.query(`select count(*)::int as total, count(ip_address)::int as with_ip from public.consent_records r join public.orders o on o.id = r.order_id where o.code = $1`, [anaOrder.code]);
  check(keptProof.rows[0].total === 2 && keptProof.rows[0].with_ip === 0, "prova de aceite fica, sem IP e navegador");

  await db.exec(`
    insert into public.orders (code, account_handle, account_name, account_platform, customer_name, customer_email, payment_method, total_cents, status, expires_at, created_at)
    values ('JD-VELHO1', '@velha', 'Velha', 'tiktok', 'Pedro Antigo', 'pedro@exemplo.com', 'pix', 1000, 'canceled', now() - interval '7 months', now() - interval '7 months'),
           ('JD-RECENT', '@nova', 'Nova', 'tiktok', 'Paula Recente', 'paula@exemplo.com', 'pix', 1000, 'canceled', now() - interval '1 month', now() - interval '1 month');
    insert into public.leads (name, stage, updated_at) values ('Lead Antigo', 'lost', now() - interval '13 months');
  `);
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.apply_retention_policy()`)), /permission denied/),
    "visitante não aplica retenção",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.run_retention_policy()`)), /permission denied/),
    "rotina interna de retenção só roda pelo banco",
  );
  const retention = (await as("authenticated", ADMIN_ID, () => db.query(`select public.apply_retention_policy() as data`))).rows[0].data;
  check(retention.anonymized_orders === 1 && retention.deleted_leads >= 1, "retenção anonimiza pedido cancelado com mais de 6 meses e apaga lead parado");
  const recent = await db.query(`select customer_name from public.orders where code = 'JD-RECENT'`);
  check(recent.rows[0].customer_name === "Paula Recente", "pedido cancelado recente fica intacto");
}

/** CPF válido a partir de 9 dígitos (mesma regra de src/domain/brazil.ts). */
function cpfFrom(base) {
  const digits = base.split("").map(Number);
  for (const length of [9, 10]) {
    const total = digits.slice(0, length).reduce((sum, digit, index) => sum + digit * (length + 1 - index), 0);
    digits.push(total % 11 < 2 ? 0 : 11 - (total % 11));
  }
  return digits.join("");
}

async function newAccount(slug) {
  const row = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ($1, 'tiktok', 'Conta Teste', '@' || $1, 1000, 37000, $2) returning id`,
    [slug, tiktokStats],
  );
  return row.rows[0].id;
}

function placeAs(accountId, buyer, headers = {}, holdMinutes = null) {
  const hold = holdMinutes === null ? "" : `, ${holdMinutes}`;
  return as(
    "anon",
    null,
    () =>
      db.query(
        `select public.place_order($1, 'Cliente Teste', $2, $3, $4, '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT}${hold}) as data`,
        [accountId, buyer.email, buyer.whatsapp, buyer.document],
      ),
    headers,
  );
}

async function securityChecks() {
  console.log("\nsegurança: IP e limite de tentativas");
  const forgedLookup = (index) =>
    as("anon", null, () => db.query(`select public.privacy_lookup('alvo@exemplo.com', 'JD-AAAAAA')`), {
      ip: "198.51.100.20",
      forwardedFor: `10.0.0.${index}`,
    });
  for (let index = 0; index < 10; index += 1) await forgedLookup(index);
  check(await rejects(() => forgedLookup(99), /too_many_attempts/), "trocar o X-Forwarded-For não fura o limite do Meus dados");
  const limitAlert = await db.query(`select body from public.notifications where kind = 'security' and title = 'Limite de tentativas atingido'`);
  check(limitAlert.rows.length === 1 && limitAlert.rows[0].body.includes("Meus dados"), "limite atingido avisa no sininho uma vez só");

  const orderPage = (index) =>
    as("anon", null, () => db.query(`select public.get_order($1) as data`, [`JD-AAA${String(index).padStart(3, "0")}`]), { ip: "198.51.100.30" });
  for (let index = 0; index < 60; index += 1) await orderPage(index);
  check(await rejects(() => orderPage(999), /too_many_attempts/), "página do pedido trava quem varre códigos");

  const limiter = await db.query(
    `select public.rate_limit_allows('teste', 'teste', 2, interval '1 hour') as a,
            public.rate_limit_allows('teste', 'teste', 2, interval '1 hour') as b,
            public.rate_limit_allows('teste', 'teste', 2, interval '1 hour') as c`,
  );
  check(limiter.rows[0].a && limiter.rows[0].b && !limiter.rows[0].c, "limite genérico recusa a tentativa além do teto");

  console.log("\nsegurança: checkout");
  const holdAccount = await newAccount("prazo-fixo");
  const holdDocument = "11222333000181";
  const held = (await placeAs(holdAccount, { email: "prazo@exemplo.com", whatsapp: "11933332222", document: holdDocument }, {}, 1440)).rows[0].data;
  const holdMinutes = await db.query(`select extract(epoch from expires_at - created_at) / 60 as minutes from public.orders where code = $1`, [held.code]);
  check(Math.round(Number(holdMinutes.rows[0].minutes)) === 10, "checkout ignora o prazo de reserva pedido pelo navegador (fica em 10 min)");

  const sameDocument = cpfFrom("123456780");
  const documentAccounts = [await newAccount("doc-1"), await newAccount("doc-2"), await newAccount("doc-3")];
  for (const [index, accountId] of documentAccounts.slice(0, 2).entries()) {
    await placeAs(accountId, { email: `doc${index}@exemplo.com`, whatsapp: `1192000000${index}`, document: sameDocument });
  }
  check(
    await rejects(
      () => placeAs(documentAccounts[2], { email: "doc9@exemplo.com", whatsapp: "11920000009", document: sameDocument }),
      /too_many_open_orders/,
    ),
    "terceiro pedido aberto com o mesmo CPF é barrado, mesmo trocando e-mail e WhatsApp",
  );

  const ipAccounts = [await newAccount("ip-1"), await newAccount("ip-2"), await newAccount("ip-3"), await newAccount("ip-4")];
  const fromIp = { ip: "198.51.100.40" };
  for (const [index, accountId] of ipAccounts.slice(0, 3).entries()) {
    await placeAs(accountId, { email: `ip${index}@exemplo.com`, whatsapp: `1193000000${index}`, document: cpfFrom(`23456789${index}`) }, fromIp);
  }
  check(
    await rejects(
      () => placeAs(ipAccounts[3], { email: "ip9@exemplo.com", whatsapp: "11930000009", document: cpfFrom("345678912") }, fromIp),
      /too_many_open_orders/,
    ),
    "quarto pedido aberto do mesmo IP é barrado, mesmo com dados diferentes",
  );

  console.log("\nsegurança: CPF cifrado");
  const stored = await db.query(
    `select customer_document, customer_document_encrypted is not null as encrypted from public.orders where code = $1`,
    [held.code],
  );
  check(stored.rows[0].customer_document === null && stored.rows[0].encrypted, "documento do pedido fica gravado só cifrado");
  const adminPlain = await as("authenticated", ADMIN_ID, () =>
    db.query(`select o.customer_document_plain as document from public.orders o where code = $1`, [held.code]),
  );
  check(adminPlain.rows[0]?.document === holdDocument, "admin lê o documento aberto");
  const strangerPlain = await as("authenticated", STRANGER_ID, () =>
    db.query(`select public.customer_document_plain(o) as document from public.orders o where code = $1`, [held.code]),
  );
  check(strangerPlain.rows.length === 0 || strangerPlain.rows[0].document === null, "usuário que não é admin não abre documento");
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.decrypt_pii('\\x00'::bytea)`)), /permission denied/),
    "visitante não chama a função que decifra",
  );

  const cipheredCustomer = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.customers (name, email, document) values ('Cliente Cifrado', 'cifrado@exemplo.com', '52998224725') returning id, document`),
  );
  const cipheredId = cipheredCustomer.rows[0].id;
  const customerPlain = () =>
    as("authenticated", ADMIN_ID, () => db.query(`select c.document_plain as document from public.customers c where id = $1`, [cipheredId]));
  check(cipheredCustomer.rows[0].document === null && (await customerPlain()).rows[0].document === "52998224725", "CPF do cliente fica cifrado e o admin lê aberto");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.customers set notes = 'Comprou duas vezes' where id = $1`, [cipheredId]));
  check((await customerPlain()).rows[0].document === "52998224725", "editar outro campo não apaga o CPF");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`update public.customers set document = '123' where id = $1`, [cipheredId])),
      /check constraint/,
    ),
    "CPF com formato errado continua barrado",
  );
  await as("authenticated", ADMIN_ID, () => db.query(`update public.customers set document = null where id = $1`, [cipheredId]));
  check((await customerPlain()).rows[0].document === null, "limpar o CPF apaga o cifrado");

  console.log("\nsegurança: admin com duas etapas e sessão com prazo");
  const ordersSeen = (options) =>
    as("authenticated", ADMIN_ID, () => db.query(`select count(*)::int as total from public.orders`), options).then((result) => result.rows[0].total);
  await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [ADMIN_ID]);
  check((await ordersSeen({ aal: "aal1" })) === 0, "admin com duas etapas ligadas não vê nada só com a senha");
  check((await ordersSeen({ aal: "aal2" })) > 0, "admin com o código conferido vê os pedidos");
  await db.query(`delete from auth.mfa_factors where user_id = $1`, [ADMIN_ID]);

  const oldSession = "00000000-0000-0000-0000-0000000005c3";
  await db.query(`insert into auth.sessions (id, user_id, created_at) values ($1, $2, now() - interval '8 days')`, [oldSession, ADMIN_ID]);
  check((await ordersSeen({ sessionId: oldSession })) === 0, "sessão aberta há mais de 7 dias perde o acesso");
  check((await ordersSeen({ sessionId: "00000000-0000-0000-0000-0000000005d4" })) === 0, "token de sessão encerrada (Sair) perde o acesso na hora");

  console.log("\nsegurança: tabela nova e vitrine");
  await db.exec(`create table public.rls_probe (id integer)`);
  const probe = await db.query(`select relrowsecurity from pg_class where oid = 'public.rls_probe'::regclass`);
  check(probe.rows[0].relrowsecurity === true, "tabela nova no schema public nasce com RLS ligado");
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.rls_probe`)), /permission denied/),
    "tabela nova não nasce aberta para a chave anon",
  );
  await db.exec(`drop table public.rls_probe`);
  check(
    await rejects(() => as("anon", null, () => db.query(`select partner_id from public.accounts`)), /permission denied/),
    "visitante não descobre qual conta é de parceiro",
  );

  console.log("\nsegurança: auditoria e avisos");
  const auditLead = await as("authenticated", ADMIN_ID, () => db.query(`insert into public.leads (name) values ('Lead Auditado') returning id`));
  await as("authenticated", ADMIN_ID, () => db.query(`delete from public.leads where id = $1`, [auditLead.rows[0].id]));
  const deletion = await db.query(`select actor_id, details from public.audit_events where action = 'delete' and entity = 'leads' and entity_id = $1`, [
    auditLead.rows[0].id,
  ]);
  check(deletion.rows[0]?.actor_id === ADMIN_ID, "exclusão fica registrada com quem apagou");
  const statusChanges = await db.query(`select count(*)::int as total from public.audit_events where entity = 'orders' and action = 'update'`);
  check(statusChanges.rows[0].total > 0, "troca de status de pedido fica registrada");
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.audit_events`)), /permission denied/),
    "visitante não lê a auditoria",
  );
  const strangerAudit = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.audit_events`));
  check(strangerAudit.rows.length === 0, "usuário que não é admin não lê a auditoria");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.audit_events (action, entity) values ('forjado', 'x')`)),
      /permission denied/,
    ),
    "nem o admin forja registro de auditoria",
  );

  await db.query(`insert into auth.sessions (id, user_id, ip) values (gen_random_uuid(), $1, '203.0.113.9')`, [ADMIN_ID]);
  const loginAudit = await db.query(`select ip_address from public.audit_events where action = 'login' order by id desc limit 1`);
  check(loginAudit.rows[0]?.ip_address === "203.0.113.9", "login de admin fica registrado com o IP");
  const loginAlert = await db.query(`select link from public.notifications where kind = 'security' and title = 'Novo login no painel'`);
  check(loginAlert.rows.length > 0 && loginAlert.rows[0].link === "/admin/configuracoes", "login de admin avisa no sininho");
  await db.query(`insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1)`, [STRANGER_ID]);
  const strangerLogin = await db.query(`select count(*)::int as total from public.audit_events where action = 'login' and actor_id = $1`, [STRANGER_ID]);
  check(strangerLogin.rows[0].total === 0, "login de quem não é admin não gera aviso");
  const adminAdded = await db.query(`select body from public.notifications where kind = 'security' and title = 'Novo acesso ao painel criado'`);
  check(adminAdded.rows[0]?.body.startsWith("jota@exemplo.com"), "usuário novo no painel avisa no sininho");
}

function placeWithSource(accountId, buyer, source, referredBy) {
  return as("anon", null, () =>
    db.query(
      `select public.place_order($1, 'Cliente Indicado', $2, $3, $4, '1990-05-10', '', 'Natal', 'RN', 'pix', ${CONSENT}, $5, $6) as data`,
      [accountId, buyer.email, buyer.whatsapp, buyer.document, source, referredBy],
    ),
  );
}

async function referralChecks() {
  console.log("\ncomo conheceu e indicação");
  const referred = await placeWithSource(
    await newAccount("indicacao-1"),
    { email: "indicado@exemplo.com", whatsapp: "11955550001", document: cpfFrom("111444777") },
    "referral",
    "  Gimena   Souza ",
  );
  const saved = await db.query(`select customer_source, customer_referred_by from public.orders where code = $1`, [referred.rows[0].data.code]);
  check(
    saved.rows[0]?.customer_source === "referral" && saved.rows[0]?.customer_referred_by === "Gimena Souza",
    "checkout grava a origem e quem indicou, sem espaço sobrando",
  );
  check(!("customer_referred_by" in referred.rows[0].data), "resposta pública do pedido não devolve quem indicou");

  const instagram = await placeWithSource(
    await newAccount("indicacao-2"),
    { email: "insta@exemplo.com", whatsapp: "11955550002", document: cpfFrom("222555888") },
    "instagram",
    "Gimena",
  );
  const fromInstagram = await db.query(`select customer_source, customer_referred_by from public.orders where code = $1`, [instagram.rows[0].data.code]);
  check(
    fromInstagram.rows[0]?.customer_source === "instagram" && fromInstagram.rows[0]?.customer_referred_by === null,
    "quem indicou é descartado quando a origem não é indicação",
  );

  const unnamedAccount = await newAccount("indicacao-3");
  const buyer = { email: "semnome@exemplo.com", whatsapp: "11955550003", document: cpfFrom("333666999") };
  check(await rejects(() => placeWithSource(unnamedAccount, buyer, "referral", " "), /invalid_referred_by/), "indicação sem o nome de quem indicou é recusada");
  check(await rejects(() => placeWithSource(unnamedAccount, buyer, "panfleto", null), /invalid_source/), "origem fora da lista é recusada");
  check(await rejects(() => placeWithSource(unnamedAccount, buyer, null, null), /invalid_source/), "checkout novo sem origem é recusado");

  const legacy = await placeAs(unnamedAccount, buyer);
  check(Boolean(legacy.rows[0]?.data.code), "checkout antigo, sem a pergunta, continua funcionando durante a publicação");

  const manual = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.customers (name, email, source, referred_by) values ('Cliente Manual', 'manual-indicado@exemplo.com', 'referral', 'Gimena') returning referred_by`),
  );
  check(manual.rows[0]?.referred_by === "Gimena", "cadastro manual guarda quem indicou");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.customers (name, source, referred_by) values ('Outro', 'referral', 'G')`)),
      /check/,
    ),
    "nome de quem indicou com uma letra só é recusado",
  );
}

function placeWithPlan(accountId, buyer, plan, firstPartCents) {
  return as("anon", null, () =>
    db.query(
      `select public.place_order($1, 'Cliente Dividido', $2, $3, $4, '1990-05-10', '', 'Natal', 'RN', $5, ${CONSENT}, 'instagram', null, $6) as data`,
      [accountId, buyer.email, buyer.whatsapp, buyer.document, plan, firstPartCents],
    ),
  );
}

async function splitPaymentChecks() {
  console.log("\npagamento dividido");
  const buyer = (n) => ({ email: `dividido${n}@exemplo.com`, whatsapp: `1195556000${n}`, document: cpfFrom(`4${n}${n}777111`.slice(0, 9)) });

  const single = await placeWithPlan(await newAccount("plano-pix"), buyer(1), "pix", null);
  const singleParts = single.rows[0].data.payments;
  check(
    singleParts.length === 1 && singleParts[0].method === "pix" && singleParts[0].amount_cents === 37000,
    "Pix à vista gera uma cobrança com o total",
  );
  check(!("transaction_nsu" in singleParts[0]), "página pública mostra a cobrança sem dados internos da transação");

  const splitAccount = await newAccount("plano-dividido");
  const split = (await placeWithPlan(splitAccount, buyer(2), "card_pix", 15000)).rows[0].data;
  const [cardPart, pixPart] = split.payments;
  check(
    split.payments.length === 2 && cardPart.method === "card" && cardPart.amount_cents === 15000 && pixPart.method === "pix" && pixPart.amount_cents === 22000,
    "cartão + Pix divide o total em duas cobranças, na ordem",
  );

  check(
    await rejects(async () => placeWithPlan(await newAccount("plano-ruim-1"), buyer(3), "two_cards", 300), /invalid_split/),
    "parte menor que R$ 5,00 é recusada",
  );
  check(
    await rejects(async () => placeWithPlan(await newAccount("plano-ruim-2"), buyer(4), "two_cards", 36800), /invalid_split/),
    "segunda parte menor que R$ 5,00 é recusada",
  );
  check(
    await rejects(async () => placeWithPlan(await newAccount("plano-ruim-3"), buyer(5), "card", 1000), /invalid_split/),
    "valor de divisão em pagamento único é recusado",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`update public.order_payments set status = 'paid' where id = $1`, [pixPart.id])), /permission denied/),
    "visitante não marca pagamento como pago",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.confirm_card_payment($1, 'tx', 'slug', 15000, 1, null)`, [cardPart.id])), /permission denied/),
    "só a Edge Function confirma cartão",
  );

  const underpaid = await db.query(`select public.confirm_card_payment($1, 'tx-1', 'slug-1', 14000, 3, null) as ok`, [cardPart.id]);
  check(underpaid.rows[0].ok === false, "cartão pago com valor menor não conta como pago");
  const paidCard = await db.query(`select public.confirm_card_payment($1, 'tx-1', 'slug-1', 15000, 3, 'https://recibo.exemplo/1') as ok`, [cardPart.id]);
  const repeated = await db.query(`select public.confirm_card_payment($1, 'tx-1', 'slug-1', 15000, 3, null) as ok`, [cardPart.id]);
  const afterCard = await db.query(`select status from public.orders where code = $1`, [split.code]);
  check(paidCard.rows[0].ok && repeated.rows[0].ok, "confirmação do cartão é aceita e repetir o aviso não muda nada");
  check(afterCard.rows[0].status === "awaiting_payment", "com só o cartão pago o pedido continua esperando o Pix");

  await as("authenticated", ADMIN_ID, () => db.query(`update public.order_payments set status = 'paid' where id = $1`, [pixPart.id]));
  const afterPix = await db.query(
    `select o.status, a.status as account_status, p.paid_at is not null as stamped
     from public.orders o join public.accounts a on a.id = o.account_id join public.order_payments p on p.id = $2
     where o.code = $1`,
    [split.code, pixPart.id],
  );
  check(afterPix.rows[0]?.status === "paid" && afterPix.rows[0]?.stamped, "Pix confirmado pelo Jota fecha o pedido como pago");

  const manual = (await placeWithPlan(await newAccount("plano-manual"), buyer(6), "two_cards", 20000)).rows[0].data;
  await as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'paid' where code = $1`, [manual.code]));
  const manualParts = await db.query(`select count(*) filter (where status = 'paid')::int as paid from public.order_payments where order_id = (select id from public.orders where code = $1)`, [manual.code]);
  check(manualParts.rows[0].paid === 2, "pedido confirmado à mão em Pedidos dá as partes como pagas");

  const canceled = (await placeWithPlan(await newAccount("plano-cancelado"), buyer(7), "card_pix", 20000)).rows[0].data;
  await as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'canceled' where code = $1`, [canceled.code]));
  const canceledParts = await db.query(`select count(*) filter (where status = 'canceled')::int as closed from public.order_payments where order_id = (select id from public.orders where code = $1)`, [canceled.code]);
  check(canceledParts.rows[0].closed === 2, "cancelar o pedido fecha as cobranças em aberto");

  const lookup = await as("anon", null, () => db.query(`select public.get_order($1) as data`, [split.code]));
  check(lookup.rows[0].data.payments.every((part) => part.status === "paid"), "página do pedido mostra as duas partes pagas");
}

async function checkoutWithoutEmailChecks() {
  console.log("\ncheckout sem e-mail");
  const buyer = { email: null, whatsapp: "(84) 99876-5432", document: cpfFrom("518273640") };
  const placed = (await placeWithPlan(await newAccount("sem-email"), buyer, "pix", null)).rows[0].data;
  check(placed.code?.startsWith("JD-") && placed.customer_email === null, "pedido sem e-mail é aceito e a página pública não inventa e-mail");
  const stored = await db.query(`select customer_email, customer_whatsapp from public.orders where code = $1`, [placed.code]);
  check(stored.rows[0].customer_email === null && stored.rows[0].customer_whatsapp === "84998765432", "pedido guarda só o WhatsApp");
  check(
    await rejects(async () => placeWithPlan(await newAccount("email-ruim"), { ...buyer, email: "sem-arroba" }, "pix", null), /invalid_email/),
    "e-mail informado continua conferido",
  );
  await placeWithPlan(await newAccount("sem-email-2"), buyer, "pix", null);
  check(
    await rejects(async () => placeWithPlan(await newAccount("sem-email-3"), buyer, "pix", null), /too_many_open_orders/),
    "teto de pedidos abertos vale pelo WhatsApp mesmo sem e-mail",
  );

  const leanAccount = await newAccount("ficha-enxuta");
  const minorAccount = await newAccount("ficha-menor");
  const lean = (
    await as("anon", null, () =>
      db.query(
        `select public.place_order($1, 'Joana Enxuta', null, '84933332222', $2, null, null, null, null, 'card', ${CONSENT}, 'tiktok', null, null) as data`,
        [leanAccount, cpfFrom("612398745")],
      ),
    )
  ).rows[0].data;
  const leanRow = await db.query(`select customer_birth_date, customer_city, customer_state, customer_instagram from public.orders where code = $1`, [lean.code]);
  check(
    Object.values(leanRow.rows[0]).every((value) => value === null),
    "pedido só com nome, WhatsApp, CPF e origem é aceito, sem nascimento, cidade, estado e Instagram",
  );
  check(
    await rejects(
      async () =>
        as("anon", null, () =>
          db.query(
            `select public.place_order($1, 'Menor Teste', null, '84922221111', $2, (current_date - interval '15 years')::date, null, null, null, 'card', ${CONSENT}, 'tiktok', null, null)`,
            [minorAccount, cpfFrom("731598246")],
          ),
        ),
      /invalid_birth_date/,
    ),
    "nascimento informado de menor de 18 continua recusado",
  );

  const byWhatsapp = (await as("anon", null, () => db.query(`select public.privacy_lookup('(84) 99876-5432', $1) as data`, [placed.code]))).rows[0].data;
  check(byWhatsapp?.contact === "84998765432" && byWhatsapp.orders.length === 2, "Meus dados abre com o WhatsApp da compra");
  const wrongPhone = (await as("anon", null, () => db.query(`select public.privacy_lookup('84911112222', $1) as data`, [placed.code]))).rows[0].data;
  check(wrongPhone === null, "WhatsApp de outra pessoa não abre o pedido");
  const empty = (await as("anon", null, () => db.query(`select public.privacy_lookup('', $1) as data`, [placed.code]))).rows[0].data;
  check(empty === null, "contato vazio não abre o pedido");

  const opened = (await as("anon", null, () => db.query(`select public.privacy_request('84998765432', $1, 'access', null) as data`, [placed.code]))).rows[0].data;
  const request = await db.query(`select email, whatsapp from public.data_requests where protocol = $1`, [opened.protocol]);
  check(request.rows[0].email === null && request.rows[0].whatsapp === "84998765432", "solicitação guarda o WhatsApp de quem entrou");

  await as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'canceled' where customer_whatsapp = '84998765432'`));
  const anonymized = (await as("authenticated", ADMIN_ID, () => db.query(`select public.anonymize_data_subject('84998765432') as data`))).rows[0].data;
  check(anonymized.anonymized_orders === 2 && anonymized.kept_orders === 0, "anonimização acha o titular pelo WhatsApp");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.anonymize_data_subject('123')`)), /invalid_contact/),
    "anonimização recusa contato inválido",
  );

  await db.exec(`
    insert into public.orders (code, account_handle, account_name, account_platform, customer_name, customer_whatsapp, payment_method, total_cents, status, expires_at, created_at)
    values ('JD-SEMMAI', '@velha2', 'Velha', 'tiktok', 'Rita Antiga', '84955554444', 'pix', 1000, 'canceled', now() - interval '7 months', now() - interval '7 months');
  `);
  await as("authenticated", ADMIN_ID, () => db.query(`select public.apply_retention_policy()`));
  const retained = await db.query(`select customer_name from public.orders where code = 'JD-SEMMAI'`);
  check(retained.rows[0].customer_name === "Titular anonimizado", "retenção também anonimiza pedido antigo sem e-mail");
}

function placeWithInstallments(accountId, buyer, plan, firstPartCents, installments) {
  return as("anon", null, () =>
    db.query(
      `select public.place_order($1, 'Cliente Parcelado', null, $2, $3, null, null, null, null, $4, ${CONSENT}, 'instagram', null, $5, 120, $6) as data`,
      [accountId, buyer.whatsapp, buyer.document, plan, firstPartCents, installments],
    ),
  );
}

async function cardInstallmentChecks() {
  console.log("\nparcelas do cartão");
  const buyer = (n) => ({ whatsapp: `8494440000${n}`, document: cpfFrom(`7${n}${n}3332220`.slice(0, 9)) });

  const card = (await placeWithInstallments(await newAccount("parcela-6x"), buyer(1), "card", null, 6)).rows[0].data;
  check(card.payments.length === 1 && card.payments[0].requested_installments === 6, "cartão grava as parcelas escolhidas e a página do pedido mostra");
  check(
    await rejects(async () => placeWithInstallments(await newAccount("parcela-13x"), buyer(2), "card", null, 13), /invalid_installments/),
    "mais de 12 parcelas é recusado",
  );
  check(
    await rejects(async () => placeWithInstallments(await newAccount("parcela-zero"), buyer(3), "card", null, 0), /invalid_installments/),
    "zero parcelas é recusado",
  );
  check(
    await rejects(async () => placeWithInstallments(await newAccount("parcela-vazia"), buyer(4), "card", null, null), /invalid_installments/),
    "cartão sem parcelas é recusado na versão nova do checkout",
  );
  check(
    await rejects(async () => placeWithInstallments(await newAccount("parcela-pix"), buyer(5), "pix", null, 3), /invalid_installments/),
    "Pix com parcelas é recusado",
  );
  check(
    await rejects(async () => placeWithInstallments(await newAccount("parcela-dividido"), buyer(6), "two_cards", 15000, 3), /invalid_installments/),
    "pagamento dividido não recebe parcelas",
  );
  const legacy = (await placeWithPlan(await newAccount("parcela-site-antigo"), { email: null, ...buyer(7) }, "card", null)).rows[0].data;
  check(legacy.payments[0].requested_installments === null, "site antigo, sem o campo, continua fechando pedido no cartão");
}

async function accountMockupChecks() {
  console.log("\nmockup da conta");
  const accountId = await newAccount("mockup");
  const fresh = await as("anon", null, () => db.query(`select mockup from public.accounts where id = $1`, [accountId]));
  check(JSON.stringify(fresh.rows[0]?.mockup) === "{}", "conta nova nasce com o mockup vazio e a vitrine lê a coluna");
  const mockup = { bio: "Moda e achadinhos", coverUrl: null, posts: ["https://exemplo.com/1.webp"] };
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set mockup = $2 where id = $1`, [accountId, mockup]));
  const saved = await as("anon", null, () => db.query(`select mockup from public.accounts where id = $1`, [accountId]));
  check(saved.rows[0]?.mockup?.bio === "Moda e achadinhos", "administrador grava o mockup e a vitrine vê");
  check(
    await rejects(() => as("anon", null, () => db.query(`update public.accounts set mockup = '{}' where id = $1`, [accountId])), /permission denied/),
    "visitante não grava o mockup",
  );
  check(
    await rejects(() => db.query(`update public.accounts set mockup = '[]' where id = $1`, [accountId]), /check constraint/),
    "mockup fora do formato de objeto é recusado",
  );
}

async function c6PixChecks() {
  console.log("\nPix automático do C6");
  const buyer = (n) => ({ email: null, whatsapp: `1195557000${n}`, document: cpfFrom(`6${n}${n}888222`.slice(0, 9)) });
  const placed = (await placeWithPlan(await newAccount("pix-c6"), buyer(1), "pix", null)).rows[0].data;
  const part = placed.payments[0];
  const txid = part.id.replaceAll("-", "");
  const charge = (id, code) =>
    db.query(`update public.order_payments set provider = 'c6', pix_txid = $2, pix_copy_paste = $3 where id = $1`, [id, txid, code]);
  const confirm = (id, tx, cents) => db.query(`select public.confirm_c6_pix_payment($1, $2, 'E1234567820261030ABCDEF', $3) as ok`, [id, tx, cents]);

  await charge(part.id, "00020101021226...copia-e-cola");
  const pending = await as("anon", null, () => db.query(`select public.get_order($1) as data`, [placed.code]));
  check(pending.rows[0].data.payments[0].pix_code === "00020101021226...copia-e-cola", "página do pedido recebe o copia e cola do C6");
  check(!("pix_end_to_end_id" in pending.rows[0].data.payments[0]), "página pública não mostra o ID do Pix");
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.confirm_c6_pix_payment($1, $2, 'E1', 37000)`, [part.id, txid])), /permission denied/),
    "visitante não confirma Pix",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.confirm_c6_pix_payment($1, $2, 'E1', 37000)`, [part.id, txid])), /permission denied/),
    "só a Edge Function confirma o Pix do C6",
  );
  check((await confirm(part.id, "outrotxid0000000000000000000000", 37000)).rows[0].ok === false, "Pix de outra cobrança não paga esta parte");
  check((await confirm(part.id, txid, 36999)).rows[0].ok === false, "Pix com valor menor não conta como pago");
  const paid = await confirm(part.id, txid, 37000);
  const repeated = await confirm(part.id, txid, 37000);
  check(paid.rows[0].ok && repeated.rows[0].ok, "Pix conferido no C6 é aceito e repetir o aviso não muda nada");
  const stored = await db.query(
    `select p.status, p.provider, p.pix_end_to_end_id, p.paid_amount_cents, p.paid_at is not null as stamped, o.status as order_status
     from public.order_payments p join public.orders o on o.id = p.order_id where p.id = $1`,
    [part.id],
  );
  const row = stored.rows[0];
  check(row.status === "paid" && row.provider === "c6" && row.stamped && row.paid_amount_cents === 37000, "parte fica paga via Pix C6 com data e valor");
  check(row.pix_end_to_end_id === "E1234567820261030ABCDEF", "ID do Pix fica gravado para o painel");
  check(row.order_status === "paid", "Pix pago fecha o pedido como pago");
  const after = await as("anon", null, () => db.query(`select public.get_order($1) as data`, [placed.code]));
  check(after.rows[0].data.payments[0].pix_code === null, "pago, o copia e cola sai da página do pedido");

  const card = (await placeWithPlan(await newAccount("pix-c6-cartao"), buyer(2), "card_pix", 15000)).rows[0].data;
  check((await confirm(card.payments[0].id, txid, 15000)).rows[0].ok === false, "confirmação de Pix não paga a parte do cartão");
  check(
    await rejects(() => db.query(`update public.order_payments set pix_txid = 'curto' where id = $1`, [card.payments[1].id]), /check constraint/),
    "txid fora do padrão do Bacen é recusado",
  );

  await c6PixReconcileChecks(buyer);
  await reservationChecks();
}

/** Chamado "Tempo de compra": reserva de 10 minutos e pedido vencido cancelado sozinho. */
async function reservationChecks() {
  await db.exec(`delete from public.rate_limit_hits`);
  const buyer = (n) => ({ email: null, whatsapp: `1195558000${n}`, document: cpfFrom(`7${n}${n}999333`.slice(0, 9)) });
  const accountId = await newAccount("reserva-10");
  const placed = (await placeWithPlan(accountId, buyer(1), "pix", null)).rows[0].data;
  const hold = await db.query(`select extract(epoch from expires_at - created_at)::int as s from public.orders where code = $1`, [placed.code]);
  check(hold.rows[0].s === 600, "checkout reserva a conta por 10 minutos");

  const cancel = async () => (await db.query(`select public.cancel_expired_orders() as n`)).rows[0].n;
  check((await cancel()) === 0, "reserva dentro do prazo não é cancelada");

  await db.query(`update public.orders set expires_at = now() - interval '1 minute' where code = $1`, [placed.code]);
  check((await cancel()) === 0, "folga de 2 minutos para o Pix pago no último segundo");

  await db.query(`update public.orders set expires_at = now() - interval '3 minutes' where code = $1`, [placed.code]);
  check((await cancel()) === 1, "reserva vencida sem pagamento é cancelada");
  const after = await db.query(
    `select o.status, a.status as account_status, p.status as part_status
     from public.orders o join public.accounts a on a.id = o.account_id join public.order_payments p on p.order_id = o.id
     where o.code = $1`,
    [placed.code],
  );
  check(
    after.rows[0].status === "canceled" && after.rows[0].account_status === "available" && after.rows[0].part_status === "canceled",
    "conta volta para a vitrine e a cobrança em aberto é cancelada",
  );

  const split = (await placeWithPlan(await newAccount("reserva-dividida"), buyer(2), "card_pix", 15000)).rows[0].data;
  await db.query(`update public.order_payments set status = 'paid' where id = $1`, [split.payments[0].id]);
  await db.query(`update public.orders set expires_at = now() - interval '10 minutes' where code = $1`, [split.code]);
  await cancel();
  const kept = await db.query(`select status from public.orders where code = $1`, [split.code]);
  check(kept.rows[0].status === "awaiting_payment", "pedido com parte já paga não é cancelado sozinho");

  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.cancel_expired_orders()`)), /permission denied/),
    "só o pg_cron cancela os vencidos",
  );
  // Com 10 minutos de reserva, pedido aberto aqui cairia no lembrete de pagamento dos testes do WhatsApp.
  await db.query(`update public.orders set status = 'canceled' where status = 'awaiting_payment' and created_at > now() - interval '1 hour'`);
}

/** Conferência do servidor: o pg_cron só chama a c6-pix enquanto houver Pix do C6 esperando. */
async function c6PixReconcileChecks(buyer) {
  const requestsCount = async () => (await db.query(`select count(*)::int as n from net.requests`)).rows[0].n;
  const reconcile = () => db.query(`select public.c6_pix_reconcile()`);

  const before = await requestsCount();
  await reconcile();
  check((await requestsCount()) === before, "sem Pix do C6 pendente a conferência não chama a função");

  const waiting = (await placeWithPlan(await newAccount("pix-c6-conferir"), buyer(3), "pix", null)).rows[0].data;
  const part = waiting.payments[0];
  await db.query(`update public.order_payments set provider = 'c6', pix_txid = $2, pix_copy_paste = 'copia-e-cola' where id = $1`, [
    part.id,
    part.id.replaceAll("-", ""),
  ]);
  await reconcile();
  check((await requestsCount()) === before, "sem os segredos no Vault a conferência só espera");

  await db.query(`select vault.create_secret('https://exemplo.supabase.co/functions/v1/c6-pix', 'c6_reconcile_url')`);
  await db.query(`select vault.create_secret('segredo-da-conferencia', 'c6_reconcile_secret')`);
  await reconcile();
  const call = await db.query(`select url, body, headers from net.requests order by id desc limit 1`);
  check(
    (await requestsCount()) === before + 1 &&
      call.rows[0].url.endsWith("/c6-pix") &&
      call.rows[0].body.action === "reconcile" &&
      call.rows[0].headers["x-c6-reconcile-secret"] === "segredo-da-conferencia",
    "Pix do C6 pendente faz a conferência chamar a c6-pix com o segredo",
  );

  await db.query(`update public.order_payments set created_at = now() - interval '4 hours' where id = $1`, [part.id]);
  await reconcile();
  check((await requestsCount()) === before + 1, "cobrança com mais de 3 h não é mais conferida");

  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.c6_pix_reconcile()`)), /permission denied/),
    "só o pg_cron chama a conferência",
  );
}

async function emailVaultChecks() {
  console.log("\ne-mails das contas");
  const saved = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.email_accounts (email, password, used_for, recovery_phone)
       values ('conta.tiktok@gmail.com', ' S3nh@ com espaço ', 'TikTok @achadinhos', '11912345678') returning id, password`,
    ),
  );
  const emailId = saved.rows[0]?.id;
  check(Boolean(emailId) && saved.rows[0].password === null, "admin salva e-mail e a senha não fica aberta na tabela");
  const stored = await db.query(`select password_encrypted is not null as encrypted from public.email_accounts where id = $1`, [emailId]);
  check(stored.rows[0]?.encrypted === true, "senha fica gravada cifrada");
  const plain = () =>
    as("authenticated", ADMIN_ID, () =>
      db.query(`select e.password_plain as password, e.has_password from public.email_accounts e where id = $1`, [emailId]),
    );
  const opened = (await plain()).rows[0];
  check(opened?.password === " S3nh@ com espaço " && opened.has_password === true, "admin lê a senha exatamente como foi digitada");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.email_accounts set notes = 'Nascimento 01/01/2000' where id = $1`, [emailId]));
  check((await plain()).rows[0]?.password === " S3nh@ com espaço ", "editar outro campo não apaga a senha");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.email_accounts (email) values ('CONTA.TIKTOK@gmail.com')`)),
      /duplicate key|unique/,
    ),
    "o mesmo e-mail não é salvo duas vezes, nem com maiúsculas",
  );
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.email_accounts (email) values ('sem-arroba')`)),
      /check constraint/,
    ),
    "e-mail sem formato válido é recusado",
  );
  const strangerRows = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.email_accounts`));
  check(strangerRows.rows.length === 0, "usuário que não é admin não enxerga os e-mails");
  const strangerPlain = await as("authenticated", STRANGER_ID, () =>
    db.query(`select public.password_plain(e) as password from public.email_accounts e where id = $1`, [emailId]),
  );
  check(strangerPlain.rows.length === 0 || strangerPlain.rows[0].password === null, "usuário que não é admin não abre a senha");
  check(
    await rejects(() => as("anon", null, () => db.query(`select id from public.email_accounts`)), /permission denied/),
    "visitante não acessa a tabela de e-mails",
  );
  await as("authenticated", ADMIN_ID, () => db.query(`update public.email_accounts set password = null where id = $1`, [emailId]));
  const cleared = (await plain()).rows[0];
  check(cleared?.password === null && cleared.has_password === false, "apagar a senha deixa o e-mail sem senha");
  await as("authenticated", ADMIN_ID, () => db.query(`delete from public.email_accounts where id = $1`, [emailId]));
  const audited = await db.query(`select count(*)::int as total from public.audit_events where action = 'delete' and entity = 'email_accounts'`);
  check(audited.rows[0].total === 1, "apagar um e-mail fica na auditoria");
}

const DEVELOPER_ID = "00000000-0000-0000-0000-00000000d003";
const DEVELOPER_SESSION = "00000000-0000-0000-0000-0000000005d3";

/** Suporte: os dois abrem e respondem; só a desenvolvedora muda a situação; ninguém escreve em nome do outro. */
async function supportChecks() {
  console.log("\nsuporte");
  await db.exec(`
    insert into auth.users (id, email) values ('${DEVELOPER_ID}', 'lay@exemplo.com');
    insert into public.admin_users (user_id, name, role) values ('${DEVELOPER_ID}', 'Layra', 'developer');
    insert into auth.sessions (id, user_id) values ('${DEVELOPER_SESSION}', '${DEVELOPER_ID}');
  `);
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });

  const opened = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.support_tickets (title, description, area, priority)
       values ('Botão de pagar', 'O botão de pagar não abre no iPhone.', 'site', 'urgent')
       returning id, status, created_by`,
    ),
  );
  const ticket = opened.rows[0];
  check(ticket?.status === "open" && ticket.created_by === ADMIN_ID, "Jota abre chamado, que nasce aberto e no nome dele");

  check(
    await rejects(
      () =>
        as("authenticated", ADMIN_ID, () =>
          db.query(
            `insert into public.support_tickets (title, description, area, created_by)
             values ('Em nome dela', 'Tentando abrir pela outra pessoa.', 'system', $1)`,
            [DEVELOPER_ID],
          ),
        ),
      /permission denied|row-level security/,
    ),
    "ninguém abre chamado em nome de outro usuário",
  );
  check(
    await rejects(
      () =>
        as("authenticated", ADMIN_ID, () =>
          db.query(`insert into public.support_tickets (title, description, area, status) values ('Já resolvido', 'Tentando abrir resolvido.', 'system', 'done')`),
        ),
      /permission denied|row-level security/,
    ),
    "chamado não nasce resolvido",
  );

  const jotaUpdate = await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.support_tickets set status = 'done' where id = $1 returning id`, [ticket.id]),
  );
  check(jotaUpdate.rows.length === 0, "Jota não muda a situação do chamado");
  check(
    await rejects(
      () => asDeveloper(() => db.query(`update public.support_tickets set title = 'Outro título' where id = $1`, [ticket.id])),
      /permission denied/,
    ),
    "desenvolvedora não reescreve o pedido do Jota",
  );

  const resolved = await asDeveloper(() =>
    db.query(`update public.support_tickets set status = 'done' where id = $1 returning status, resolved_at`, [ticket.id]),
  );
  check(resolved.rows[0]?.status === "done" && resolved.rows[0].resolved_at !== null, "desenvolvedora resolve o chamado e a data fica gravada");
  const reopened = await asDeveloper(() =>
    db.query(`update public.support_tickets set status = 'in_progress' where id = $1 returning resolved_at`, [ticket.id]),
  );
  check(reopened.rows[0]?.resolved_at === null, "reabrir apaga a data de resolvido");

  const before = (await db.query(`select updated_at from public.support_tickets where id = $1`, [ticket.id])).rows[0].updated_at;
  const reply = await asDeveloper(() =>
    db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Vou olhar hoje.') returning author_id`, [ticket.id]),
  );
  check(reply.rows[0]?.author_id === DEVELOPER_ID, "resposta fica no nome de quem escreveu");
  const jotaReply = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Obrigado!') returning id`, [ticket.id]),
  );
  check(jotaReply.rows.length === 1, "Jota responde no chamado");
  const after = (await db.query(`select updated_at from public.support_tickets where id = $1`, [ticket.id])).rows[0].updated_at;
  check(new Date(after).getTime() >= new Date(before).getTime(), "resposta nova sobe o chamado na lista");

  const thread = await as("authenticated", ADMIN_ID, () =>
    db.query(`select count(*)::int as total from public.support_replies where ticket_id = $1`, [ticket.id]),
  );
  check(thread.rows[0].total === 2, "os dois leem a conversa inteira");

  const strangerTickets = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.support_tickets`));
  check(strangerTickets.rows.length === 0, "usuário que não é admin não vê chamados");
  check(
    await rejects(() => as("anon", null, () => db.query(`select id from public.support_tickets`)), /permission denied/),
    "visitante não acessa os chamados",
  );
  const jotaDelete = await as("authenticated", ADMIN_ID, () => db.query(`delete from public.support_tickets where id = $1 returning id`, [ticket.id]));
  check(jotaDelete.rows.length === 0, "Jota não apaga chamado");

  console.log("\nsuporte estilo GLPI");
  const glpi = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.support_tickets (title, description, kind, area, priority)
       values ('Melhorar a vitrine', 'Quero filtro por nicho na vitrine.', 'improvement', 'site', 'low') returning id, kind`,
    ),
  );
  const glpiId = glpi.rows[0].id;
  check(glpi.rows[0].kind === "improvement", "chamado guarda o tipo (melhoria)");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.support_tickets (title, description, kind, area) values ('Tipo errado', 'Tipo que não existe.', 'outro', 'site')`)),
      /check constraint/,
    ),
    "tipo fora da lista é recusado",
  );
  const waiting = await asDeveloper(() => db.query(`update public.support_tickets set status = 'waiting' where id = $1 returning status`, [glpiId]));
  check(waiting.rows[0]?.status === "waiting", "desenvolvedora deixa o chamado aguardando o Jota");
  await asDeveloper(() => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Qual nicho primeiro?')`, [glpiId]));
  const stillWaiting = await db.query(`select status from public.support_tickets where id = $1`, [glpiId]);
  check(stillWaiting.rows[0].status === "waiting", "resposta dela não tira o chamado de aguardando");
  await as("authenticated", ADMIN_ID, () => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Beleza primeiro.')`, [glpiId]));
  const reopenedByJota = await db.query(`select status from public.support_tickets where id = $1`, [glpiId]);
  check(reopenedByJota.rows[0].status === "open", "resposta do Jota devolve o chamado para pendente");

  const okAttachment = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.support_attachments (ticket_id, path, kind, name, content_type, size_bytes)
       values ($1::uuid, $1::text || '/print.png', 'image', 'print.png', 'image/png', 120000) returning created_by`,
      [glpiId],
    ),
  );
  check(okAttachment.rows[0]?.created_by === ADMIN_ID, "Jota anexa imagem no chamado, no nome dele");
  const badAttachment = (path, contentType) =>
    rejects(
      () =>
        as("authenticated", ADMIN_ID, () =>
          db.query(
            `insert into public.support_attachments (ticket_id, path, kind, name, content_type, size_bytes)
             values ($1, $2, 'image', 'arquivo', $3, 10)`,
            [glpiId, path, contentType],
          ),
        ),
      /check constraint/,
    );
  check(await badAttachment("outra-pasta/x.png", "image/png"), "anexo fora da pasta do chamado é recusado");
  check(await badAttachment(`${glpiId}/virus.exe`, "application/x-msdownload"), "arquivo que não é imagem nem vídeo é recusado");
  const otherReply = await db.query(`select id from public.support_replies where ticket_id <> $1 limit 1`, [glpiId]);
  check(
    await rejects(
      () =>
        as("authenticated", ADMIN_ID, () =>
          db.query(
            `insert into public.support_attachments (ticket_id, reply_id, path, kind, name, content_type, size_bytes)
             values ($1::uuid, $2, $1::text || '/a.png', 'image', 'a.png', 'image/png', 10)`,
            [glpiId, otherReply.rows[0].id],
          ),
        ),
      /row-level security/,
    ),
    "anexo não se prende a resposta de outro chamado",
  );
  const strangerFiles = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.support_attachments`));
  check(strangerFiles.rows.length === 0, "usuário que não é admin não vê anexos");
  const bucket = await db.query(`select public, file_size_limit from storage.buckets where id = 'support'`);
  check(bucket.rows[0]?.public === false && Number(bucket.rows[0].file_size_limit) === 52428800, "bucket do suporte é privado, com limite de 50 MB");
  const uploaded = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into storage.objects (bucket_id, name) values ('support', $1::text || '/print.png') returning id`, [glpiId]),
  );
  check(uploaded.rows.length === 1, "admin sobe arquivo no bucket do suporte");
  check(
    await rejects(
      () => as("authenticated", STRANGER_ID, () => db.query(`insert into storage.objects (bucket_id, name) values ('support', 'x/y.png')`)),
      /row-level security/,
    ),
    "usuário que não é admin não sobe arquivo no suporte",
  );
  const strangerObjects = await as("authenticated", STRANGER_ID, () => db.query(`select id from storage.objects where bucket_id = 'support'`));
  check(strangerObjects.rows.length === 0, "usuário que não é admin não lê arquivos do suporte");

  console.log("\netiquetas e andamento do suporte");
  const label = await asDeveloper(() => db.query(`insert into public.support_labels (name, color) values ('Falta testar', 'amber') returning id`));
  const labelId = label.rows[0]?.id;
  check(Boolean(labelId), "desenvolvedora cria etiqueta");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`insert into public.support_labels (name, color) values ('Do Jota', 'pink')`)), /row-level security/),
    "Jota não cria etiqueta",
  );
  check(
    await rejects(() => asDeveloper(() => db.query(`insert into public.support_labels (name, color) values ('  falta TESTAR ', 'red')`)), /duplicate key|unique/),
    "nome repetido (sem diferenciar maiúsculas) é recusado",
  );
  check(
    await rejects(() => asDeveloper(() => db.query(`insert into public.support_labels (name, color) values ('Cor errada', 'orange')`)), /check constraint/),
    "cor fora da paleta é recusada",
  );
  const labeled = await asDeveloper(() => db.query(`update public.support_tickets set label_id = $1 where id = $2 returning label_id`, [labelId, glpiId]));
  check(labeled.rows[0]?.label_id === labelId, "desenvolvedora põe a etiqueta no chamado");
  const jotaLabel = await as("authenticated", ADMIN_ID, () => db.query(`update public.support_tickets set label_id = null where id = $1 returning id`, [glpiId]));
  check(jotaLabel.rows.length === 0, "Jota não troca a etiqueta");
  const jotaSeesLabel = await as("authenticated", ADMIN_ID, () => db.query(`select name from public.support_labels where id = $1`, [labelId]));
  check(jotaSeesLabel.rows[0]?.name === "Falta testar", "Jota vê as etiquetas");
  await asDeveloper(() => db.query(`delete from public.support_labels where id = $1`, [labelId]));
  const unlabeled = await db.query(`select label_id from public.support_tickets where id = $1`, [glpiId]);
  check(unlabeled.rows[0].label_id === null, "apagar a etiqueta deixa o chamado sem etiqueta");

  const historyBefore = (await db.query(`select count(*)::int as total from public.support_status_events where ticket_id = $1`, [glpiId])).rows[0].total;
  await asDeveloper(() => db.query(`update public.support_tickets set status = 'in_progress' where id = $1`, [glpiId]));
  await asDeveloper(() => db.query(`update public.support_tickets set status = 'waiting' where id = $1`, [glpiId]));
  await as("authenticated", ADMIN_ID, () => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Respondido.')`, [glpiId]));
  const history = await as("authenticated", ADMIN_ID, () =>
    db.query(`select from_status, to_status, author_id from public.support_status_events where ticket_id = $1 order by created_at, id`, [glpiId]),
  );
  const recent = history.rows.slice(historyBefore);
  check(
    recent.length === 3 &&
      recent[0].to_status === "in_progress" &&
      recent[0].author_id === DEVELOPER_ID &&
      recent[2].from_status === "waiting" &&
      recent[2].to_status === "open" &&
      recent[2].author_id === null,
    "andamento registra cada troca, e a reabertura automática fica sem autor",
  );
  await asDeveloper(() => db.query(`update public.support_tickets set label_id = null where id = $1`, [glpiId]));
  const sameStatus = (await db.query(`select count(*)::int as total from public.support_status_events where ticket_id = $1`, [glpiId])).rows[0].total;
  check(sameStatus === historyBefore + 3, "mexer na etiqueta não cria troca de situação no andamento");
  check(
    await rejects(
      () => as("authenticated", ADMIN_ID, () => db.query(`insert into public.support_status_events (ticket_id, to_status) values ($1, 'done')`, [glpiId])),
      /permission denied/,
    ),
    "ninguém escreve no andamento pelo painel",
  );

  console.log("\napagar chamado e TI da desenvolvedora");
  const doomed = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.support_tickets (title, description, area) values ('Para apagar', 'Chamado que vai ser apagado.', 'site') returning id`),
  );
  const doomedId = doomed.rows[0].id;
  await asDeveloper(() => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Resposta que vai junto.')`, [doomedId]));
  await asDeveloper(() => db.query(`update public.support_tickets set status = 'done' where id = $1`, [doomedId]));
  // O app apaga os anexos antes do chamado: o bucket só deixa mexer em arquivo de chamado que ainda existe.
  const doomedFile = `${doomedId}/arquivo.png`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('support', $1)`, [doomedFile]);
  const removedFile = await asDeveloper(() => db.query(`delete from storage.objects where bucket_id = 'support' and name = $1 returning id`, [doomedFile]));
  check(removedFile.rows.length === 1, "desenvolvedora apaga os arquivos do chamado no bucket");
  const deleted = await asDeveloper(() => db.query(`delete from public.support_tickets where id = $1 returning id`, [doomedId]));
  check(deleted.rows.length === 1, "desenvolvedora apaga chamado");
  const leftovers = await db.query(
    `select (select count(*) from public.support_replies where ticket_id = $1)::int as replies,
            (select count(*) from public.support_status_events where ticket_id = $1)::int as events`,
    [doomedId],
  );
  check(leftovers.rows[0].replies === 0 && leftovers.rows[0].events === 0, "respostas e andamento saem junto com o chamado");
  const jotaFilePath = `${glpiId}/arquivo.png`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('support', $1)`, [jotaFilePath]);
  const jotaFile = await as("authenticated", ADMIN_ID, () => db.query(`delete from storage.objects where bucket_id = 'support' and name = $1 returning id`, [jotaFilePath]));
  check(jotaFile.rows.length === 0, "Jota não apaga arquivos do suporte");

  const accesses = await asDeveloper(() => db.query(`select user_id, email, role, mfa_enabled, active_sessions from public.list_access_users()`));
  const jotaAccess = accesses.rows.find((row) => row.user_id === ADMIN_ID);
  check(accesses.rows.length >= 2 && jotaAccess?.email === "jota@exemplo.com" && jotaAccess.active_sessions >= 1, "TI vê os acessos com e-mail e sessões");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select * from public.list_access_users()`)), /forbidden/),
    "Jota não abre a lista de acessos da TI",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.list_access_users()`)), /permission denied/),
    "visitante não abre a lista de acessos",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.end_user_sessions($1)`, [DEVELOPER_ID])), /forbidden/),
    "Jota não encerra sessões de ninguém",
  );
  check(
    await rejects(() => asDeveloper(() => db.query(`select public.end_user_sessions($1)`, [STRANGER_ID])), /user_not_found/),
    "TI só encerra sessão de usuário do sistema",
  );
  await db.query(`insert into auth.sessions (id, user_id) values ('00000000-0000-0000-0000-0000000005a9', $1)`, [ADMIN_ID]);
  const ended = await asDeveloper(() => db.query(`select public.end_user_sessions($1) as total`, [ADMIN_ID]));
  const remaining = (await db.query(`select count(*)::int as total from auth.sessions where user_id = $1`, [ADMIN_ID])).rows[0].total;
  check(ended.rows[0].total >= 2 && remaining === 0, "TI encerra todas as sessões do Jota");
  check(
    !(await as("authenticated", ADMIN_ID, () => db.query(`select public.is_admin() as ok`))).rows[0].ok,
    "com as sessões encerradas, o Jota perde o acesso na hora",
  );
  await db.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [SESSION_OF[ADMIN_ID], ADMIN_ID]);
  check(
    await rejects(() => db.query(`update public.admin_users set whatsapp = '12ab' where user_id = $1`, [ADMIN_ID]), /check constraint/),
    "WhatsApp do usuário só com dígitos",
  );

  console.log("\nmodo visualização da desenvolvedora");
  const secretCustomer = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.customers (name, email, document) values ('Cliente Sigiloso', 'sigilo@exemplo.com', '52998224725') returning id`),
  );
  const customerId = secretCustomer.rows[0].id;
  const documentOf = (fn) => fn(() => db.query(`select c.document_plain as document from public.customers c where id = $1`, [customerId]));
  check((await documentOf((q) => as("authenticated", ADMIN_ID, q))).rows[0].document === "52998224725", "Jota continua lendo o CPF do cliente");
  const devCustomer = await documentOf(asDeveloper);
  check(devCustomer.rows.length === 1 && devCustomer.rows[0].document === null, "desenvolvedora vê o cliente, mas o CPF volta vazio");

  const devOrders = await asDeveloper(() => db.query(`select o.customer_document_plain as document from public.orders o where o.customer_document_encrypted is not null`));
  check(devOrders.rows.length > 0 && devOrders.rows.every((row) => row.document === null), "CPF dos pedidos volta vazio para a desenvolvedora");

  const vault = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.email_accounts (email, password) values ('sigilo.conta@gmail.com', 'S3nhaSecreta') returning id`),
  );
  const vaultId = vault.rows[0].id;
  const passwordOf = (fn) => fn(() => db.query(`select e.password_plain as password, e.has_password from public.email_accounts e where id = $1`, [vaultId]));
  check((await passwordOf((q) => as("authenticated", ADMIN_ID, q))).rows[0].password === "S3nhaSecreta", "Jota continua abrindo a senha do e-mail");
  const devVault = (await passwordOf(asDeveloper)).rows[0];
  check(devVault?.password === null && devVault.has_password === true, "desenvolvedora sabe que há senha, mas não a lê");
}

const HELPER_ID = "00000000-0000-0000-0000-00000000e004";
const HELPER_SESSION = "00000000-0000-0000-0000-0000000005e4";

/** Ajudante: só lê e escreve nas áreas que o admin liberou; o resto da loja fica fechado. */
async function helperChecks() {
  console.log("\najudantes e permissões");
  await db.exec(`
    insert into auth.users (id, email) values ('${HELPER_ID}', 'ajudante@exemplo.com');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Ajudante', 'helper', '{accounts,orders}');
    insert into auth.sessions (id, user_id) values ('${HELPER_SESSION}', '${HELPER_ID}');
  `);
  const asHelper = (fn) => as("authenticated", HELPER_ID, fn, { sessionId: HELPER_SESSION });
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const count = async (fn, sql, params = []) => (await fn(() => db.query(sql, params))).rows.length;

  const flags = (
    await asHelper(() =>
      db.query(`select public.is_admin() as admin, public.is_staff() as staff, public.current_admin_role() as role,
                       public.has_permission('accounts') as accounts, public.has_permission('finance') as finance`),
    )
  ).rows[0];
  check(flags.staff === true && flags.admin === false && flags.role === "helper", "ajudante entra no sistema, mas não tem acesso completo");
  check(flags.accounts === true && flags.finance === false, "ajudante tem só as áreas liberadas");
  check((await count(asHelper, `select 1 from public.admin_users`)) === 1, "ajudante lê só a própria linha de usuário (o login precisa dela)");
  check(await rejects(() => asHelper(() => db.query(`select * from public.list_admin_users()`)), /forbidden/), "ajudante não vê a lista de usuários");

  // Contas: liberado
  const account = await asHelper(() =>
    db.query(
      `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
       values ('conta-do-ajudante', 'tiktok', 'Conta do Ajudante', '@ajudante', 2000, 40000, $1) returning id`,
      [tiktokStats],
    ),
  );
  check(account.rows.length === 1, "ajudante com Contas cadastra conta");
  const accountId = account.rows[0].id;
  const edited = await asHelper(() => db.query(`update public.accounts set price_cents = 42000 where id = $1 returning id`, [accountId]));
  check(edited.rows.length === 1, "ajudante com Contas edita conta");
  const photo = await asHelper(() => db.query(`insert into storage.objects (bucket_id, name) values ('media', 'accounts/ajudante.webp') returning id`));
  check(photo.rows.length === 1, "ajudante com Contas sobe foto da conta");

  // Pedidos: liberado (confirma Pix, entrega e lê a mensagem pronta)
  const placed = await as("anon", null, () =>
    db.query(
      `select public.place_order($1, 'Cliente do Ajudante', null, '84977770001', $2, null, null, null, null, 'pix', ${CONSENT}, 'instagram', null, null, 120) as data`,
      [accountId, cpfFrom("515151515")],
    ),
  );
  const order = placed.rows[0].data;
  check((await count(asHelper, `select 1 from public.orders where code = $1`, [order.code])) === 1, "ajudante com Pedidos vê o pedido");
  const paid = await asHelper(() =>
    db.query(`update public.order_payments set status = 'paid' where id = $1 and method = 'pix' returning id`, [order.payments[0].id]),
  );
  check(paid.rows.length === 1, "ajudante com Pedidos confirma o Pix");
  const delivered = await asHelper(() => db.query(`update public.orders set status = 'delivered' where code = $1 returning status`, [order.code]));
  check(delivered.rows[0]?.status === "delivered", "ajudante com Pedidos marca como entregue");
  const cpf = (await asHelper(() => db.query(`select o.customer_document_plain as document from public.orders o where code = $1`, [order.code]))).rows[0];
  check(cpf !== undefined && cpf.document === null, "CPF do cliente volta vazio para o ajudante");
  check((await count(asHelper, `select 1 from public.message_templates`)) > 0, "ajudante com Pedidos lê as mensagens prontas para mandar ao cliente");
  const templateEdit = await asHelper(() => db.query(`update public.message_templates set body = body returning 1`));
  check(templateEdit.rows.length === 0, "ajudante sem Automação não edita as mensagens prontas");

  // Fechado: financeiro, clientes, parceiros, CRM, cofre de e-mails, site, suporte, auditoria
  check((await count(asHelper, `select 1 from public.revenues`)) === 0, "ajudante sem Financeiro não vê receitas");
  check((await count(asHelper, `select 1 from public.expenses`)) === 0, "ajudante sem Financeiro não vê despesas");
  const expenseEdit = await asHelper(() => db.query(`update public.expenses set description = description returning 1`));
  check(expenseEdit.rows.length === 0, "ajudante sem Financeiro não mexe em despesa");
  check((await count(asHelper, `select 1 from public.customers`)) === 0, "ajudante sem Clientes não vê clientes");
  check((await count(asHelper, `select 1 from public.partners`)) === 0, "ajudante sem Parceiros não vê parceiros");
  check((await count(asHelper, `select 1 from public.leads`)) === 0, "ajudante sem CRM não vê leads");
  check((await count(asHelper, `select 1 from public.email_accounts`)) === 0, "ajudante sem E-mails não vê o cofre");
  check((await count(asHelper, `select 1 from public.support_tickets`)) === 0, "ajudante não vê o suporte");
  check((await count(asHelper, `select 1 from public.audit_events`)) === 0, "ajudante não vê a auditoria");
  check((await count(asHelper, `select 1 from public.data_requests`)) === 0, "ajudante não vê pedidos de LGPD");
  const siteEdit = await asHelper(() => db.query(`update public.store_settings set guarantee_days = guarantee_days returning 1`));
  check(siteEdit.rows.length === 0, "ajudante sem Site não muda as configurações da loja");
  check((await count(asHelper, `select 1 from public.notifications where kind not in ('order', 'payment')`)) === 0, "sininho do ajudante só mostra pedido novo e pagamento confirmado");
  await asHelper(() => db.query(`select public.update_my_profile('Ajudante Novo')`));
  const renamed = await db.query(`select name from public.admin_users where user_id = $1`, [HELPER_ID]);
  check(renamed.rows[0].name === "Ajudante Novo", "ajudante muda o próprio nome");

  // O admin libera e tira áreas
  check(
    await rejects(() => asHelper(() => db.query(`select public.set_admin_user_access($1, 'admin', '{}')`, [HELPER_ID])), /forbidden|self/),
    "ajudante não muda o próprio acesso",
  );
  await asAdmin(() => db.query(`select public.set_admin_user_access($1, 'helper', '{emails}')`, [HELPER_ID]));
  const vault = await asAdmin(() =>
    db.query(`insert into public.email_accounts (email, password) values ('cofre.ajudante@gmail.com', 'SenhaDoCofre1') returning id`),
  );
  const opened = (await asHelper(() => db.query(`select e.password_plain as password from public.email_accounts e where id = $1`, [vault.rows[0].id]))).rows[0];
  check(opened?.password === "SenhaDoCofre1", "liberado E-mails, o ajudante abre a senha do cofre");
  check((await count(asHelper, `select 1 from public.orders`)) === 0, "tirado Pedidos, o ajudante para de ver os pedidos na hora");
  const listed = (await asAdmin(() => db.query(`select role, permissions from public.list_admin_users() where user_id = $1`, [HELPER_ID]))).rows[0];
  check(listed?.role === "helper" && listed.permissions.join() === "emails", "lista de usuários mostra papel e áreas do ajudante");

  check(await rejects(() => asAdmin(() => db.query(`select public.set_admin_user_access($1, 'helper', '{}')`, [ADMIN_ID])), /self/), "admin não rebaixa a si mesmo");
  check(
    await rejects(() => asAdmin(() => db.query(`select public.set_admin_user_access($1, 'helper', '{}')`, [DEVELOPER_ID])), /forbidden/),
    "papel da desenvolvedora não muda por aqui",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`select public.set_admin_user_access($1, 'helper', '{tudo}')`, [HELPER_ID])), /check constraint|violates/),
    "área que não existe é recusada",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`select public.set_admin_user_access($1, 'developer', '{}')`, [HELPER_ID])), /invalid/),
    "ninguém vira desenvolvedora por aqui",
  );

  // Promover e rebaixar
  await asAdmin(() => db.query(`select public.set_admin_user_access($1, 'admin', '{orders}')`, [HELPER_ID]));
  const promoted = (await db.query(`select role, permissions from public.admin_users where user_id = $1`, [HELPER_ID])).rows[0];
  check(promoted.role === "admin" && promoted.permissions.length === 0, "virar admin dá acesso completo e limpa as áreas");
  check((await asHelper(() => db.query(`select public.is_admin() as ok`))).rows[0].ok === true, "admin promovido passa a ver tudo");
  await asHelper(() => db.query(`select public.set_admin_user_access($1, 'helper', '{}')`, [ADMIN_ID]));
  check((await db.query(`select role from public.admin_users where user_id = $1`, [ADMIN_ID])).rows[0].role === "helper", "com outro admin no sistema, um admin pode virar ajudante");
  // Volta ao começo (Jota admin, ajudante com Pedidos) e confere a trava do último admin.
  await db.query(`update public.admin_users set role = 'admin', permissions = '{}' where user_id = $1`, [ADMIN_ID]);
  await db.query(`update public.admin_users set role = 'helper', permissions = '{orders}' where user_id = $1`, [HELPER_ID]);
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });
  check(
    await rejects(() => asDeveloper(() => db.query(`select public.set_admin_user_access($1, 'helper', '{}')`, [ADMIN_ID])), /last/),
    "o último admin não pode virar ajudante",
  );

  console.log("\naviso de login e ficha do usuário");
  const developerLogins = `select 1 from public.notifications where title = 'Novo login no painel' and body like 'Layra entrou%'`;
  check((await count(asAdmin, developerLogins)) === 0, "Jota não vê no sininho quando a desenvolvedora entra");
  check((await count(asDeveloper, developerLogins)) > 0, "a desenvolvedora vê o aviso do próprio login");
  const helperLogin = `select 1 from public.notifications where title = 'Novo login no painel' and body like 'Ajudante%'`;
  check((await count(asAdmin, helperLogin)) > 0, "Jota vê quando um ajudante entra");
  check((await count(asDeveloper, helperLogin)) === 0, "login de ajudante não vai para a desenvolvedora");
  await db.query(`update public.admin_users set whatsapp = '84981225361' where user_id = $1`, [HELPER_ID]);
  const record = (await asAdmin(() => db.query(`select whatsapp from public.list_admin_users() where user_id = $1`, [HELPER_ID]))).rows[0];
  check(record?.whatsapp === "84981225361", "lista de usuários traz o WhatsApp para mandar o acesso");
  await db.query(`update public.admin_users set role = 'admin', permissions = '{}' where user_id = $1`, [ADMIN_ID]);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function legalEditingChecks() {
  console.log("\ntermos e política editáveis");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asHelper = (fn) => as("authenticated", HELPER_ID, fn, { sessionId: HELPER_SESSION });
  const current = async () =>
    Object.fromEntries((await as("anon", null, () => db.query(`select * from public.current_legal_documents()`))).rows.map((row) => [row.slug, row]));

  const before = await current();
  check(
    before.terms?.version === "1.1.0" && before.terms.content?.title && before.privacy?.content?.sections?.length > 0 && before.terms.controller?.brand,
    "o site lê a versão no ar com o texto e os dados da empresa",
  );

  const contentOf = (row) => ({ title: row.content.title, summary: row.content.summary, sections: row.content.sections });
  const documents = { terms: contentOf(before.terms), privacy: contentOf(before.privacy) };
  const publish = (fn, docs, controller, note = "Ajuste de texto") =>
    fn(() => db.query(`select public.publish_legal_documents($1, $2, $3) as count`, [docs, controller, note]));

  check(
    await rejects(() => publish(asHelper, documents, before.terms.controller), /forbidden/),
    "ajudante sem a área Site não publica os termos",
  );
  check(await rejects(() => publish((fn) => as("anon", null, fn), documents, before.terms.controller), /permission denied/), "visitante não publica");

  const unchanged = await publish(asAdmin, documents, before.terms.controller);
  check(unchanged.rows[0].count === 0, "publicar sem mudar nada não cria versão");

  const editedTerms = { ...documents.terms, title: "Termos de Uso da Jota" };
  const once = await publish(asAdmin, { ...documents, terms: editedTerms }, before.terms.controller, "Título novo");
  const afterTerms = await current();
  check(once.rows[0].count === 1, "só o documento que mudou ganha versão nova");
  check(afterTerms.terms.version === "1.2.0" && afterTerms.privacy.version === "1.1.0", "termos vão para 1.2.0 e a política fica na 1.1.0");
  check(
    afterTerms.terms.content.history[0]?.summary === "Título novo" && afterTerms.terms.content.history.length === before.terms.content.history.length + 1,
    "a mudança entra no topo do histórico de versões",
  );
  const stillCurrent = await db.query(`select public.is_current_legal_document('terms', '1.2.0', $1) as ok, public.is_current_legal_document('terms', '1.1.0', $2) as old`, [
    afterTerms.terms.sha256,
    before.terms.sha256,
  ]);
  check(stillCurrent.rows[0].ok === true && stillCurrent.rows[0].old === false, "o checkout passa a aceitar só a versão nova");

  const controller = { ...before.terms.controller, legalName: "  Jota Digitais LTDA  ", document: "" };
  const both = await publish(asAdmin, { ...documents, terms: editedTerms }, controller, "Dados da empresa");
  const afterController = await current();
  check(both.rows[0].count === 2 && afterController.terms.version === "1.3.0" && afterController.privacy.version === "1.2.0", "dados da empresa mudam os dois documentos");
  check(afterController.privacy.controller.legalName === "Jota Digitais LTDA" && afterController.privacy.controller.document === null, "dados da empresa saem limpos (vazio vira a preencher)");

  const broken = { ...documents, privacy: { ...documents.privacy, sections: [] } };
  check(await rejects(() => publish(asAdmin, broken, controller), /invalid_legal_document/), "documento sem seção é recusado");
  const badBlock = { ...documents, privacy: { ...documents.privacy, sections: [{ id: "x", title: "X", blocks: [{ type: "script", text: "oi" }] }] } };
  check(await rejects(() => publish(asAdmin, badBlock, controller), /invalid_legal_document/), "bloco desconhecido é recusado");
  check(await rejects(() => publish(asAdmin, documents, controller, "x"), /invalid_legal_document/), "precisa dizer o que mudou");
}

async function supportForwardChecks() {
  console.log("\nchamado encaminhado avisa o Jota");
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const created = await asDeveloper(() =>
    db.query(`insert into public.support_tickets (title, description, area) values ('Revisar banner', 'Preciso que você aprove o banner.', 'site') returning id`),
  );
  const id = created.rows[0].id;
  const notices = async () =>
    (await db.query(`select title from public.notifications where kind = 'support' and link = $1 and recipient_role = 'admin'`, [`/admin/suporte/${id}`])).rows;

  await asDeveloper(() => db.query(`update public.support_tickets set status = 'waiting' where id = $1`, [id]));
  const after = await notices();
  check(after.length === 1 && after[0].title.startsWith("Layra encaminhou para você"), "encaminhar para o Jota avisa no sininho dele");

  const jotaSees = await asAdmin(() => db.query(`select 1 from public.notifications where link = $1`, [`/admin/suporte/${id}`]));
  check(jotaSees.rows.length === 1, "o Jota lê o aviso do encaminhamento");

  await asDeveloper(() => db.query(`update public.support_tickets set status = 'in_progress' where id = $1`, [id]));
  await asDeveloper(() => db.query(`update public.support_tickets set status = 'waiting' where id = $1`, [id]));
  check((await notices()).length === 1, "encaminhar de novo logo em seguida não repete o aviso");

  const internal = await asDeveloper(() =>
    db.query(`insert into public.support_tickets (title, description, area, internal) values ('Nota interna', 'Anotação só minha sobre o sistema.', 'system', true) returning id`),
  );
  await asDeveloper(() => db.query(`update public.support_tickets set status = 'waiting' where id = $1`, [internal.rows[0].id]));
  const internalNotices = await db.query(`select 1 from public.notifications where link = $1`, [`/admin/suporte/${internal.rows[0].id}`]);
  check(internalNotices.rows.length === 0, "chamado interno não avisa");

  const preview = await asDeveloper(() => db.query(`select title from public.list_admin_notifications(30, 50)`));
  check(preview.rows.some((row) => row.title.startsWith("Layra encaminhou")), "no Ver como o Jota, a desenvolvedora vê o sininho dele");
  check(await rejects(() => asAdmin(() => db.query(`select * from public.list_admin_notifications(30, 50)`)), /forbidden/), "só a desenvolvedora usa a leitura do sininho do Jota");
}

async function supportPriorityChecks() {
  console.log("\nprioridade do chamado");
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asHelper = (fn) => as("authenticated", HELPER_ID, fn, { sessionId: HELPER_SESSION });
  const created = await asDeveloper(() =>
    db.query(`insert into public.support_tickets (title, description, area, priority) values ('Trocar prioridade', 'Chamado para trocar a prioridade.', 'site', 'low') returning id`),
  );
  const id = created.rows[0].id;
  const priority = async () => (await db.query(`select priority from public.support_tickets where id = $1`, [id])).rows[0].priority;
  const setPriority = (fn, value) => fn(() => db.query(`select public.set_support_ticket_priority($1, $2)`, [id, value]));

  await setPriority(asAdmin, "urgent");
  check((await priority()) === "urgent", "Jota muda a prioridade de um chamado que a Lay abriu");
  await setPriority(asDeveloper, "normal");
  check((await priority()) === "normal", "a Lay também muda a prioridade");
  check(await rejects(() => setPriority(asAdmin, "altissima"), /invalid_priority/), "prioridade desconhecida é recusada");
  check(await rejects(() => setPriority(asHelper, "urgent"), /forbidden/), "ajudante não muda prioridade");
  check(await rejects(() => asAdmin(() => db.query(`update public.support_tickets set priority = 'low' where id = $1`, [id])), /permission denied/), "ninguém muda a prioridade direto na tabela");

  await asDeveloper(() => db.query(`update public.support_tickets set status = 'done' where id = $1`, [id]));
  check(await rejects(() => setPriority(asAdmin, "urgent"), /forbidden/), "chamado finalizado não muda mais de prioridade");
}

/** Chama a versão de 20 argumentos pelos nomes, como o site faz pelo PostgREST. */
function placeWithCoupon(accountId, buyer, plan, firstPartCents, couponCode) {
  const [termsVersion, termsSha, privacyVersion, privacySha] = CONSENT.split(", ").map((value) => value.slice(1, -1));
  return as("anon", null, () =>
    db.query(
      `select public.place_order(p_account_id => $1, p_name => 'Cliente Cupom', p_email => $2, p_whatsapp => $3, p_document => $4,
         p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => $5::public.payment_method,
         p_terms_version => $8, p_terms_sha256 => $9, p_privacy_version => $10, p_privacy_sha256 => $11,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => $6::integer, p_hold_minutes => 120,
         p_installments => null::integer, p_coupon_code => $7::text) as data`,
      [accountId, buyer.email, buyer.whatsapp, buyer.document, plan, firstPartCents, couponCode, termsVersion, termsSha, privacyVersion, privacySha],
    ),
  );
}

const previewCoupon = (code, accountId, ip) =>
  as("anon", null, () => db.query(`select public.preview_coupon($1, $2) as data`, [code, accountId]), { ip }).then((r) => r.rows[0].data);

async function couponChecks() {
  console.log("\ncupons");
  const buyer = (n) => ({ email: `cupom${n}@exemplo.com`, whatsapp: `1195557000${n}`, document: cpfFrom(`5${n}${n}888222`.slice(0, 9)) });
  const createCoupon = (sql) => as("authenticated", ADMIN_ID, () => db.query(sql));

  await createCoupon(`insert into public.coupons (code, kind, value) values ('DEZ', 'percent', 10)`);
  await createCoupon(`insert into public.coupons (code, kind, value, max_uses) values ('CINQUENTA', 'fixed', 5000, 1)`);
  await createCoupon(`insert into public.coupons (code, kind, value, ends_at) values ('VENCIDO', 'percent', 20, now() - interval '1 day')`);
  await createCoupon(`insert into public.coupons (code, kind, value, active) values ('PAUSADO', 'percent', 20, false)`);
  await createCoupon(`insert into public.coupons (code, kind, value) values ('GIGANTE', 'fixed', 9999900)`);
  check((await db.query(`select count(*)::int as n from public.coupons`)).rows[0].n === 5, "admin cria cupons");

  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.coupons`)), /permission denied/),
    "visitante não lista os cupons",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`insert into public.coupons (code, kind, value) values ('HACK', 'percent', 90)`)), /permission denied/),
    "visitante não cria cupom",
  );
  const strangerSees = await as("authenticated", STRANGER_ID, () => db.query(`select count(*)::int as n from public.coupons`));
  check(strangerSees.rows[0].n === 0, "usuário logado de fora do painel não vê cupom");
  check(
    await rejects(() => createCoupon(`insert into public.coupons (code, kind, value) values ('TUDO', 'percent', 100)`), /check/),
    "desconto de 100% é recusado",
  );
  check(
    await rejects(() => createCoupon(`insert into public.coupons (code, kind, value) values ('dez minúsculo', 'percent', 10)`), /check/),
    "código fora do padrão (minúscula, espaço) é recusado",
  );

  const account = await newAccount("cupom-previa");
  const preview = await previewCoupon(" dez ", account, "10.0.0.1");
  check(preview.code === "DEZ" && preview.discount_cents === 3700 && preview.total_cents === 33300, "prévia: 10% de R$ 370 = R$ 37 de desconto");
  check((await previewCoupon("NAOEXISTE", account, "10.0.0.1")).error === "coupon_not_found", "prévia de cupom inexistente avisa o erro");
  check((await previewCoupon("VENCIDO", account, "10.0.0.1")).error === "coupon_expired", "cupom vencido é recusado");
  check((await previewCoupon("PAUSADO", account, "10.0.0.1")).error === "coupon_inactive", "cupom desativado é recusado");
  const huge = await previewCoupon("GIGANTE", account, "10.0.0.1");
  check(huge.total_cents === 500, "desconto maior que o preço para em R$ 5,00 de total");

  for (let i = 0; i < 20; i += 1) await previewCoupon(`TESTE${i}`, account, "10.0.0.9");
  check((await previewCoupon("DEZ", account, "10.0.0.9")).error === "too_many_attempts", "prévia limita tentativas por visitante (erros contam)");

  const placed = (await placeWithCoupon(await newAccount("cupom-pix"), buyer(1), "pix", null, "dez")).rows[0].data;
  check(
    placed.total_cents === 33300 && placed.discount_cents === 3700 && placed.coupon_code === "DEZ" && placed.payments[0].amount_cents === 33300,
    "pedido com cupom grava o desconto e cobra o total com desconto",
  );

  const split = (await placeWithCoupon(await newAccount("cupom-dividido"), buyer(2), "card_pix", 13300, "DEZ")).rows[0].data;
  check(
    split.payments[0].amount_cents === 13300 && split.payments[1].amount_cents === 20000,
    "pagamento dividido usa o total com desconto",
  );

  const first = (await placeWithCoupon(await newAccount("cupom-limite-1"), buyer(3), "pix", null, "CINQUENTA")).rows[0].data;
  check(first.total_cents === 32000, "cupom de R$ 50 tira R$ 50");
  check(
    await rejects(async () => placeWithCoupon(await newAccount("cupom-limite-2"), buyer(4), "pix", null, "CINQUENTA"), /coupon_exhausted/),
    "cupom de uso único não vale no segundo pedido",
  );
  await db.query(`update public.orders set status = 'canceled' where code = $1`, [first.code]);
  const again = (await placeWithCoupon(await newAccount("cupom-limite-3"), buyer(5), "pix", null, "CINQUENTA")).rows[0].data;
  check(again.total_cents === 32000, "pedido cancelado devolve o uso do cupom");

  check(
    await rejects(async () => placeWithCoupon(await newAccount("cupom-errado"), buyer(6), "pix", null, "INVENTADO"), /coupon_not_found/),
    "pedido com cupom inexistente é recusado (não sai sem o desconto que a pessoa esperava)",
  );

  const uses = await as("authenticated", ADMIN_ID, () => db.query(`select c.code, c.coupon_uses as uses from public.coupons c where code in ('DEZ', 'CINQUENTA') order by code`));
  check(uses.rows[0].uses === 1 && uses.rows[1].uses === 2, "painel vê quantas vezes cada cupom foi usado");

  const plain = (await placeWithCoupon(await newAccount("cupom-sem"), buyer(7), "pix", null, null)).rows[0].data;
  check(plain.total_cents === 37000 && plain.discount_cents === 0 && plain.coupon_code === null, "sem cupom, o pedido segue com o preço cheio");
}

/** Checkout do carrinho pelos nomes, como o site faz pelo PostgREST. Cada chamada com um IP próprio, como na vida real. */
function placeCart(accountIds, buyer, plan, { firstPartCents = null, couponCode = null, ip = "10.1.0.1" } = {}) {
  const [termsVersion, termsSha, privacyVersion, privacySha] = CONSENT.split(", ").map((value) => value.slice(1, -1));
  return as(
    "anon",
    null,
    () =>
      db.query(
        `select public.place_cart_order(p_account_ids => $1::uuid[], p_name => 'Cliente Carrinho', p_whatsapp => $2, p_document => $3,
           p_payment_method => $4::public.payment_method, p_terms_version => $7, p_terms_sha256 => $8, p_privacy_version => $9,
           p_privacy_sha256 => $10, p_source => 'instagram', p_referred_by => null, p_first_part_cents => $5::integer,
           p_installments => null::integer, p_coupon_code => $6::text) as data`,
        [accountIds, buyer.whatsapp, buyer.document, plan, firstPartCents, couponCode, termsVersion, termsSha, privacyVersion, privacySha],
      ),
    { ip },
  ).then((result) => result.rows[0].data);
}

async function cartAccounts(prefix, prices) {
  const ids = [];
  for (const [index, price] of prices.entries()) {
    const id = await newAccount(`${prefix}-${index}`);
    await db.query(`update public.accounts set price_cents = $2 where id = $1`, [id, price]);
    ids.push(id);
  }
  return ids;
}

const cartOrders = (cartCode) =>
  db.query(
    `select o.code, o.status, o.total_cents, o.discount_cents, o.coupon_id is not null as counts_coupon, a.status as account_status
     from public.orders o join public.accounts a on a.id = o.account_id where o.cart_code = $1 order by o.code = $1 desc, o.code`,
    [cartCode],
  ).then((result) => result.rows);

async function cartChecks() {
  console.log("\ncarrinho");
  const buyer = (n) => ({ whatsapp: `1195558000${n}`, document: cpfFrom(`6${n}${n}444555`.slice(0, 9)) });

  const ids = await cartAccounts("carrinho-pix", [10000, 30000, 20000]);
  const lead = await placeCart(ids, buyer(1), "pix", { ip: "10.1.0.1" });
  check(lead.cart_code === lead.code && lead.account_id === ids[1], "o pedido principal é o da conta mais cara");
  check(lead.cart_items.length === 3 && lead.cart_items[0].code === lead.code, "página do pedido lista as 3 contas do carrinho");
  check(lead.payments.length === 1 && lead.payments[0].amount_cents === 60000, "uma cobrança só, com a soma das contas");
  const orders = await cartOrders(lead.code);
  check(orders.length === 3 && orders.every((order) => order.account_status === "reserved"), "cada conta vira um pedido e fica reservada");
  const consents = await db.query(
    `select count(*)::int as n from public.consent_records r join public.orders o on o.id = r.order_id where o.cart_code = $1`,
    [lead.code],
  );
  check(consents.rows[0].n === 2, "aceite dos termos gravado uma vez, no pedido principal");

  await as("authenticated", ADMIN_ID, () => db.query(`update public.order_payments set status = 'paid' where id = $1`, [lead.payments[0].id]));
  const paid = await cartOrders(lead.code);
  check(paid.every((order) => order.status === "paid"), "Pix pago fecha o carrinho inteiro como pago");
  const sibling = await as("anon", null, () => db.query(`select public.get_order($1) as data`, [paid[1].code]), { ip: "10.1.0.50" });
  const siblingData = sibling.rows[0].data;
  check(siblingData.cart_code === lead.code && siblingData.cart_items.length === 0, "pedido de dentro do carrinho aponta para o principal");

  const couponIds = await cartAccounts("carrinho-cupom", [10000, 20000, 33333]);
  const preview = await as("anon", null, () => db.query(`select public.preview_cart_coupon('DEZ', $1::uuid[]) as data`, [couponIds]), { ip: "10.1.0.2" });
  check(preview.rows[0].data.discount_cents === 6333 && preview.rows[0].data.total_cents === 57000, "prévia do cupom vale sobre a soma do carrinho");
  const usesBefore = (await db.query(`select public.coupon_uses(c) as n from public.coupons c where code = 'DEZ'`)).rows[0].n;
  const withCoupon = await placeCart(couponIds, buyer(2), "card_pix", { couponCode: "dez", firstPartCents: 27000, ip: "10.1.0.2" });
  const couponOrders = await cartOrders(withCoupon.code);
  const discountSum = couponOrders.reduce((sum, order) => sum + order.discount_cents, 0);
  const totalSum = couponOrders.reduce((sum, order) => sum + order.total_cents, 0);
  check(discountSum === 6333 && totalSum === 57000, "desconto repartido entre as contas fecha com o desconto do cupom");
  check(couponOrders.every((order) => order.total_cents > 0 && order.discount_cents > 0), "cada conta leva sua parte do desconto");
  check(
    withCoupon.payments[0].amount_cents === 27000 && withCoupon.payments[1].amount_cents === 30000,
    "pagamento dividido usa o total do carrinho com desconto",
  );
  const usesAfter = (await db.query(`select public.coupon_uses(c) as n from public.coupons c where code = 'DEZ'`)).rows[0].n;
  check(usesAfter === usesBefore + 1, "cupom conta um uso por carrinho, não por conta");

  const cancelIds = await cartAccounts("carrinho-cancela", [15000, 15000]);
  const toCancel = await placeCart(cancelIds, buyer(3), "pix", { ip: "10.1.0.3" });
  await as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = 'canceled' where code = $1`, [toCancel.code]));
  const canceled = await cartOrders(toCancel.code);
  check(
    canceled.every((order) => order.status === "canceled" && order.account_status === "available"),
    "cancelar o principal cancela o carrinho e libera as contas",
  );

  const [free, taken] = await cartAccounts("carrinho-ocupado", [12000, 12000]);
  await db.query(`update public.accounts set status = 'sold' where id = $1`, [taken]);
  check(await rejects(() => placeCart([free, taken], buyer(4), "pix", { ip: "10.1.0.4" }), /account_unavailable/), "conta vendida no carrinho barra o pedido");
  const untouched = await db.query(`select status from public.accounts where id = $1`, [free]);
  check(untouched.rows[0].status === "available", "nenhuma conta fica reservada quando o carrinho falha");

  check(await rejects(() => placeCart([free, free], buyer(4), "pix", { ip: "10.1.0.4" }), /invalid_cart/), "conta repetida no carrinho é recusada");
  check(await rejects(() => placeCart([free], buyer(4), "pix", { ip: "10.1.0.4" }), /invalid_cart/), "carrinho de uma conta só vai pelo checkout normal");

  const single = await placeWithCoupon(await newAccount("carrinho-limite-solo"), { email: null, ...buyer(5) }, "pix", null, null);
  check(Boolean(single.rows[0].data.code), "cliente com um pedido aberto");
  const firstCart = await placeCart(await cartAccounts("carrinho-limite-a", [9000, 9000, 9000]), buyer(5), "pix", { ip: "10.1.0.5" });
  check(firstCart.cart_items.length === 3, "carrinho de 3 contas conta como um pedido em aberto");
  check(
    await rejects(async () => placeCart(await cartAccounts("carrinho-limite-b", [9000, 9000]), buyer(5), "pix", { ip: "10.1.0.6" }), /too_many_open_orders/),
    "terceiro pedido em aberto do mesmo cliente é recusado",
  );
}

async function accountCountryChecks() {
  console.log("\npaís da conta");
  const id = await newAccount("pais-padrao");
  const fallback = await as("anon", null, () => db.query(`select country from public.accounts where id = $1`, [id]));
  check(fallback.rows[0]?.country === "BR", "conta sem país escolhido vale como Brasil e o visitante lê o país");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set country = 'US' where id = $1`, [id]));
  check((await db.query(`select country from public.accounts where id = $1`, [id])).rows[0].country === "US", "admin troca o país da conta");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set country = 'XX' where id = $1`, [id])), /accounts_country/),
    "país fora da lista é recusado",
  );

  const visible = await as("anon", null, () => db.query(`select code, name from public.countries`));
  check(visible.rows.length === 20 && visible.rows.some((row) => row.name === "Reino Unido"), "visitante lê os 20 países de fábrica (filtro do site)");
  check(
    await rejects(() => as("anon", null, () => db.query(`insert into public.countries (code, name) values ('HACK', 'Hack')`)), /permission denied/),
    "visitante não cria país",
  );
  const strangerInsert = rejects(
    () => as("authenticated", STRANGER_ID, () => db.query(`insert into public.countries (code, name) values ('ESTRANHO', 'Estranho')`)),
    /row-level security/,
  );
  check(await strangerInsert, "usuário de fora do painel não cria país");
  await as("authenticated", ADMIN_ID, () => db.query(`insert into public.countries (code, name) values ('NOVA-ZELANDIA', 'Nova Zelândia')`));
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set country = 'NOVA-ZELANDIA' where id = $1`, [id]));
  const embedded = await as("anon", null, () =>
    db.query(`select c.name from public.accounts a join public.countries c on c.code = a.country where a.id = $1`, [id]),
  );
  check(embedded.rows[0]?.name === "Nova Zelândia", "admin cria país na ficha e a conta já usa ele");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`insert into public.countries (code, name) values ('NZ2', 'nova zelândia')`)), /countries_name_key/),
    "país repetido (mesmo nome, outra caixa) é recusado",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`delete from public.countries where code = 'NOVA-ZELANDIA'`)), /permission denied/),
    "país não é apagado pelo painel",
  );

  console.log("\nficha técnica da conta");
  const sheet = JSON.stringify([{ label: "Seguidores", value: "1.259" }, { label: "Garantia", value: "7 dias" }]);
  const fresh = await as("anon", null, () => db.query(`select specs from public.accounts where id = $1`, [id]));
  check(fresh.rows[0] && fresh.rows[0].specs === null, "conta nova nasce com a ficha automática e o visitante lê a coluna");
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set specs = $2::jsonb where id = $1`, [id, sheet]));
  const written = await as("anon", null, () => db.query(`select specs from public.accounts where id = $1`, [id]));
  check(written.rows[0]?.specs?.[1]?.value === "7 dias", "admin grava a ficha da conta e a vitrine lê");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set specs = '[]'::jsonb where id = $1`, [id])), /accounts_specs/),
    "ficha vazia é recusada (vazia = voltar à automática)",
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set specs = '{"a":1}'::jsonb where id = $1`, [id])), /accounts_specs/),
    "ficha fora do formato de lista é recusada",
  );
  await as("authenticated", ADMIN_ID, () => db.query(`update public.accounts set specs = null where id = $1`, [id]));
  check((await db.query(`select specs from public.accounts where id = $1`, [id])).rows[0].specs === null, "voltar à automática apaga a ficha escrita");
}

async function partnerTagChecks() {
  console.log("\napelidos do parceiro");
  const created = await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.partners (name, commission_percent, tags) values ('Gimena Souza', 10, array['gi', 'gih']) returning id, tags`),
  );
  check(created.rows[0]?.tags?.join(",") === "gi,gih", "admin cadastra os apelidos do parceiro");
  const fresh = await as("authenticated", ADMIN_ID, () => db.query(`insert into public.partners (name, commission_percent) values ('Sem Apelido', 10) returning tags`));
  check(Array.isArray(fresh.rows[0]?.tags) && fresh.rows[0].tags.length === 0, "parceiro sem apelido nasce com a lista vazia");
  const tooMany = `array[${Array.from({ length: 11 }, (_, i) => `'t${i}'`).join(", ")}]`;
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`update public.partners set tags = ${tooMany} where id = $1`, [created.rows[0].id])), /partners_tags/),
    "mais de 10 apelidos é recusado",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select tags from public.partners`)), /permission denied/),
    "visitante não vê os apelidos dos parceiros",
  );
}

async function referralPayoutChecks() {
  console.log("\npagamento por indicação do parceiro");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const created = await asAdmin(() => db.query(`insert into public.partners (name, commission_percent) values ('Paga Pontos', 10) returning id, referral_points_paid`));
  const id = created.rows[0].id;
  check(created.rows[0].referral_points_paid === 0, "parceiro novo nasce com 0 pontos pagos");
  const paid = await asAdmin(() => db.query(`select public.pay_partner_referral_points($1, 10) as partner`, [id]));
  check(paid.rows[0].partner.referral_points_paid === 10, "\"Já paguei\" soma 10 pontos pagos e devolve o parceiro");
  await asAdmin(() => db.query(`select public.pay_partner_referral_points($1, 10)`, [id]));
  check((await db.query(`select referral_points_paid from public.partners where id = $1`, [id])).rows[0].referral_points_paid === 20, "dois pagamentos somam 20");
  check(
    await rejects(() => asAdmin(() => db.query(`select public.pay_partner_referral_points($1, 0)`, [id])), /invalid_points/),
    "pagamento de 0 pontos é recusado",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`select public.pay_partner_referral_points(gen_random_uuid(), 10)`)), /partner_not_found/),
    "parceiro que não existe é recusado",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.pay_partner_referral_points($1, 10)`, [id])), /forbidden/),
    "quem não é da equipe não marca pagamento",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select public.pay_partner_referral_points($1, 10)`, [id])), /permission denied/),
    "visitante não chama o pagamento",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`update public.partners set referral_points_paid = -1 where id = $1`, [id])), /partners_referral_points_paid/),
    "pontos pagos negativos são recusados",
  );
  await asAdmin(() => db.query(`delete from public.partners where id = $1`, [id]));
}

async function webPushChecks() {
  console.log("\npush no celular");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const endpoint = "https://fcm.googleapis.com/fcm/send/aparelho-do-jota";
  const requestsCount = async () => (await db.query(`select count(*)::int as n from net.requests`)).rows[0].n;

  await asAdmin(() => db.query(`select public.save_push_subscription($1, 'chave', 'segredo', 'Android')`, [endpoint]));
  const own = await asAdmin(() => db.query(`select endpoint, device from public.push_subscriptions`));
  check(own.rows.length === 1 && own.rows[0].device === "Android", "admin liga o aviso no aparelho e vê a inscrição");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.save_push_subscription('https://x.example/a', 'k', 'a')`)), /forbidden/),
    "quem não é do sistema não inscreve aparelho",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://x.example/b', 'k', 'a')`, [ADMIN_ID])), /permission denied/),
    "inscrição só entra pela função",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`select public.save_push_subscription('http://inseguro.example/a', 'k', 'a')`)), /push_subscriptions_endpoint/),
    "endereço sem https é recusado",
  );

  await asAdmin(() => db.query(`insert into public.push_preferences (kinds) values (array['order', 'payment'])`));
  check(
    await rejects(() => asAdmin(() => db.query(`update public.push_preferences set kinds = array['spam']`)), /push_preferences_kinds/),
    "tipo de aviso desconhecido é recusado",
  );

  const before = await requestsCount();
  await db.query(`insert into public.notifications (kind, title) values ('news', 'Sem segredo no Vault')`);
  check((await requestsCount()) === before, "sem os segredos no Vault nenhum envio sai");

  await db.query(`select vault.create_secret('https://exemplo.supabase.co/functions/v1/push-send', 'push_send_url')`);
  await db.query(`select vault.create_secret('segredo-de-teste', 'push_send_secret')`);
  await db.exec(`
    insert into public.orders (code, account_handle, account_name, account_platform, customer_name, customer_email, payment_method, total_cents, status, expires_at)
    values ('JD-PUSH01', '@pago.sozinho', 'Pago', 'tiktok', 'Carla Push', 'carla@exemplo.com', 'pix', 25000, 'awaiting_payment', now() + interval '1 hour'),
           ('JD-PUSH02', '@pago.na.mao', 'Na mão', 'tiktok', 'Davi Push', 'davi@exemplo.com', 'pix', 9900, 'awaiting_payment', now() + interval '1 hour');
  `);
  const queued = await db.query(`select url, body, headers from net.requests order by id desc limit 1`);
  check(
    queued.rows[0]?.url.endsWith("/push-send") && queued.rows[0]?.headers["x-push-secret"] === "segredo-de-teste" && queued.rows[0]?.body.notification_id,
    "venda nova chama a push-send com o segredo",
  );

  // Como a Edge Function do pagamento: sem usuário logado.
  await as("postgres", null, () => db.query(`update public.orders set status = 'paid' where code = 'JD-PUSH01'`));
  const paid = await db.query(`select title, body from public.notifications where kind = 'payment' and title like '%JD-PUSH01'`);
  check(paid.rows.length === 1 && paid.rows[0].body.includes("R$ 250,00"), "pagamento confirmado sozinho vira aviso com o valor");

  await asAdmin(() => db.query(`update public.orders set status = 'paid' where code = 'JD-PUSH02'`));
  const manual = await db.query(`select 1 from public.notifications where kind = 'payment' and title like '%JD-PUSH02'`);
  check(manual.rows.length === 0, "quem marca como pago no painel não recebe aviso do próprio clique");

  const seen = await asAdmin(() => db.query(`select 1 from public.notifications where kind = 'payment' and title like '%JD-PUSH01'`));
  check(seen.rows.length === 1, "admin vê o pagamento confirmado no sininho");

  await asAdmin(() => db.query(`select public.delete_push_subscription($1)`, [endpoint]));
  check((await db.query(`select count(*)::int as n from public.push_subscriptions`)).rows[0].n === 0, "desligar apaga a inscrição do aparelho");
}

/** Entrega automática pelo WhatsApp: fila no pagamento, dados só para a função e liga e desliga no painel. */
async function whatsappDeliveryChecks() {
  console.log("\nentrega automática pelo WhatsApp");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const queuedFor = async (code) =>
    (await db.query(`select m.kind, m.to_phone, m.status from public.whatsapp_messages m join public.orders o on o.id = m.order_id where o.code = $1`, [code])).rows;
  const requestsCount = async () => (await db.query(`select count(*)::int as n from net.requests`)).rows[0].n;
  const newOrder = (code, whatsapp, extra = "") =>
    db.query(
      `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at${extra ? ", cart_code" : ""})
       values ($1, $2, '@conta.entregue', 'Entregue', 'tiktok', 'Bruna Zap', 'bruna@exemplo.com', $3, 'pix', 37000, 'awaiting_payment', now() + interval '1 hour'${extra ? ", $4" : ""})`,
      extra ? [code, accountId, whatsapp, extra] : [code, accountId, whatsapp],
    );

  const settings = await asAdmin(() => db.query(`select auto_delivery, mode from public.whatsapp_settings`));
  check(settings.rows[0]?.auto_delivery === true && settings.rows[0]?.mode === "test", "entrega começa ligada e em modo teste");
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_settings set mode = 'live'`)), /permission denied/),
    "painel não tira do modo teste",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select id from public.whatsapp_messages`)), /permission denied/),
    "visitante não lê as mensagens",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.whatsapp_messages (kind, to_phone) values ('delivery', '5511999999999')`)), /permission denied/),
    "mensagem só entra pelo banco e pela função",
  );

  const accountId = (await db.query(`select id from public.accounts limit 1`)).rows[0].id;
  await db.query(`update public.accounts set status = 'available' where id = $1`, [accountId]);
  // Como o painel salva (supabase-delivery.ts): update na conta que já tem login, sem upsert.
  await asAdmin(() =>
    db.query(`update public.account_profile_logins set username = 'perfil.zap', password = 'SenhaPerfil1' where account_id = $1`, [accountId]),
  );
  const saved = await asAdmin(() => db.query(`select l.profile_password_plain as password from public.account_profile_logins l where account_id = $1`, [accountId]));
  check(saved.rows[0]?.password === "SenhaPerfil1", "salvar de novo o login do perfil grava a senha nova");
  await asAdmin(() => db.query(`insert into public.email_accounts (email, password, account_id) values ('zap@exemplo.com', 'SenhaEmail1', $1)`, [accountId]));

  const before = await requestsCount();
  await newOrder("JD-WAP001", "11987654321");
  await as("postgres", null, () => db.query(`update public.orders set status = 'paid' where code = 'JD-WAP001'`));
  const first = await queuedFor("JD-WAP001");
  check(first.length === 1 && first[0].kind === "payment_confirmed" && first[0].to_phone === "5511987654321" && first[0].status === "queued", "pedido pago entra na fila com o 55 no número");
  check((await requestsCount()) === before, "sem os segredos no Vault a mensagem só espera na fila");

  await db.query(`select vault.create_secret('https://exemplo.supabase.co/functions/v1/whatsapp-send', 'whatsapp_send_url')`);
  await db.query(`select vault.create_secret('segredo-zap', 'whatsapp_send_secret')`);
  await db.query(`update public.orders set status = 'delivered' where code = 'JD-WAP001'`);
  await db.query(`update public.accounts set status = 'available' where id = $1`, [accountId]);
  await newOrder("JD-WAP002", "5511912345678");
  await asAdmin(() => db.query(`update public.orders set status = 'paid' where code = 'JD-WAP002'`));
  const call = await db.query(`select url, body, headers from net.requests order by id desc limit 1`);
  check(
    call.rows[0]?.url.endsWith("/whatsapp-send") && call.rows[0]?.headers["x-whatsapp-secret"] === "segredo-zap" && call.rows[0]?.body.message_id,
    "pagamento confirmado no painel também chama a whatsapp-send com o segredo",
  );
  check((await queuedFor("JD-WAP002"))[0]?.to_phone === "5511912345678", "número que já tem o 55 não ganha outro");

  await db.query(`grant usage on schema public to service_role`);
  const orderId = (await db.query(`select id from public.orders where code = 'JD-WAP002'`)).rows[0].id;
  const items = await as("service_role", null, () => db.query(`select * from public.whatsapp_delivery_items($1)`, [orderId]));
  const item = items.rows[0];
  check(
    items.rows.length === 1 && item.email === "zap@exemplo.com" && item.email_password === "SenhaEmail1" && item.profile_username === "perfil.zap" && item.profile_password === "SenhaPerfil1",
    "função recebe o login aberto da conta",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`select * from public.whatsapp_delivery_items($1)`, [orderId])), /permission denied/),
    "ninguém do painel chama a função com as senhas",
  );

  await asAdmin(() => db.query(`update public.whatsapp_settings set auto_delivery = false`));
  await db.query(`update public.orders set status = 'delivered' where code = 'JD-WAP002'`);
  await db.query(`update public.accounts set status = 'available' where id = $1`, [accountId]);
  await newOrder("JD-WAP003", "11911112222");
  await as("postgres", null, () => db.query(`update public.orders set status = 'paid' where code = 'JD-WAP003'`));
  check((await queuedFor("JD-WAP003")).length === 0, "com a entrega desligada nada entra na fila");
  await asAdmin(() => db.query(`update public.whatsapp_settings set auto_delivery = true`));

  await db.query(`update public.orders set status = 'delivered' where code = 'JD-WAP003'`);
  await db.query(`update public.accounts set status = 'available' where id = $1`, [accountId]);
  await newOrder("JD-WAP004", "11933334444", "JD-WAP999");
  await as("postgres", null, () => db.query(`update public.orders set status = 'paid' where code = 'JD-WAP004'`));
  check((await queuedFor("JD-WAP004")).length === 0, "conta de carrinho que não é a principal não dispara outra mensagem");

  const seen = await asAdmin(() => db.query(`select o.code from public.whatsapp_messages m join public.orders o on o.id = m.order_id`));
  const seenCodes = seen.rows.map((row) => row.code);
  check(seenCodes.includes("JD-WAP001") && seenCodes.includes("JD-WAP002"), "admin vê o registro das mensagens");

  // Fase 2: aviso ao Jota quando ninguém pede o acesso em 30 minutos.
  const alertsCount = async () => (await db.query(`select count(*)::int as n from public.notifications where title like 'Acesso não pedido%'`)).rows[0].n;
  await db.query(`update public.orders set status = 'delivered' where code = 'JD-WAP004'`);
  await db.query(`update public.accounts set status = 'available' where id = $1`, [accountId]);
  await newOrder("JD-WAP005", "11955556666");
  await as("postgres", null, () => db.query(`update public.orders set status = 'paid' where code = 'JD-WAP005'`));
  const markSent = (code, minutes) =>
    db.query(
      `update public.whatsapp_messages m set status = 'sent', sent_at = now() - make_interval(mins => $2) from public.orders o where o.id = m.order_id and o.code = $1`,
      [code, minutes],
    );
  await markSent("JD-WAP005", 10);
  await db.query(`select public.whatsapp_alert_pending_access()`);
  check((await alertsCount()) === 0, "antes de 30 minutos o Jota não é avisado");
  await markSent("JD-WAP005", 40);
  await markSent("JD-WAP002", 40);
  const alerted = (await db.query(`select public.whatsapp_alert_pending_access() as n`)).rows[0].n;
  check(alerted === 1 && (await alertsCount()) === 1, "pedido ainda pago 30 minutos depois do aviso vira alerta (entregue não)");
  await db.query(`select public.whatsapp_alert_pending_access()`);
  check((await alertsCount()) === 1, "o mesmo pedido não é avisado duas vezes");
  check(
    await rejects(() => asAdmin(() => db.query(`select public.whatsapp_alert_pending_access()`)), /permission denied/),
    "painel não dispara os alertas",
  );
}

/** Entrega da conta: mensagens salvas para quem cuida dos pedidos e login do perfil com a senha cifrada. */
async function deliveryMessageChecks() {
  console.log("\nmensagens de entrega e login do perfil");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });

  const message = await asAdmin(() =>
    db.query(`insert into public.delivery_messages (name, body) values ('Instagram', 'Oi, {nome}! *Usuário:* {usuario}') returning id, created_by`),
  );
  check(Boolean(message.rows[0]?.id) && message.rows[0].created_by === ADMIN_ID, "admin salva uma mensagem de entrega com autor");
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.delivery_messages (name, body) values ('   ', 'texto')`)), /check constraint/),
    "mensagem sem nome é recusada",
  );
  const strangerMessages = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.delivery_messages`));
  check(strangerMessages.rows.length === 0, "quem não é da equipe não vê as mensagens salvas");
  check(
    await rejects(() => as("anon", null, () => db.query(`select id from public.delivery_messages`)), /permission denied/),
    "visitante não acessa as mensagens salvas",
  );

  const monetized = await asAdmin(() =>
    db.query(`insert into public.delivery_messages (name, body, account_kind) values ('Monetizada', 'Oi, {nome}!', 'tiktokMonetized') returning id`),
  );
  await asAdmin(() =>
    db.query(`update public.delivery_messages set account_kind = 'tiktokMonetized' where id = $1`, [message.rows[0].id]),
  );
  const kinds = await asAdmin(() => db.query(`select id, account_kind from public.delivery_messages where id = any($1)`, [[message.rows[0].id, monetized.rows[0].id]]));
  const kindOf = (id) => kinds.rows.find((row) => row.id === id)?.account_kind;
  check(
    kindOf(message.rows[0].id) === "tiktokMonetized" && kindOf(monetized.rows[0].id) === null,
    "cada tipo de conta abre com uma mensagem só: a última ganha o tipo",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`update public.delivery_messages set account_kind = 'tiktok-shop' where id = $1`, [monetized.rows[0].id])), /check constraint/),
    "tipo de conta desconhecido é recusado",
  );
  await asAdmin(() => db.query(`delete from public.delivery_messages where id = $1`, [monetized.rows[0].id]));

  const account = (await db.query(`select id from public.accounts limit 1`)).rows[0];
  const saved = await asAdmin(() =>
    db.query(
      `insert into public.account_profile_logins (account_id, username, password) values ($1, 'perfil.teste', ' Perf!l 2026 ') returning password`,
      [account.id],
    ),
  );
  check(saved.rows[0]?.password === null, "senha do perfil não fica aberta na tabela");
  const stored = await db.query(`select password_encrypted is not null as encrypted from public.account_profile_logins where account_id = $1`, [account.id]);
  check(stored.rows[0]?.encrypted === true, "senha do perfil fica gravada cifrada");
  const plain = (runner) =>
    runner(() => db.query(`select l.username, l.profile_password_plain as password from public.account_profile_logins l where account_id = $1`, [account.id]));
  const opened = (await plain(asAdmin)).rows[0];
  check(opened?.username === "perfil.teste" && opened.password === " Perf!l 2026 ", "admin lê usuário e senha do perfil como foram digitados");
  await asAdmin(() => db.query(`update public.account_profile_logins set username = 'perfil.novo' where account_id = $1`, [account.id]));
  check((await plain(asAdmin)).rows[0]?.password === " Perf!l 2026 ", "trocar o usuário não apaga a senha do perfil");
  const developerView = (await plain(asDeveloper)).rows[0];
  check(developerView?.password === null, "a desenvolvedora não abre a senha do perfil");
  const strangerLogins = await as("authenticated", STRANGER_ID, () => db.query(`select account_id from public.account_profile_logins`));
  check(strangerLogins.rows.length === 0, "quem não é da equipe não vê o login dos perfis");
  check(
    await rejects(() => as("anon", null, () => db.query(`select account_id from public.account_profile_logins`)), /permission denied/),
    "visitante não acessa o login dos perfis",
  );
}

/** Juntar chamados: só a desenvolvedora; juntado não recebe resposta; separar volta como era. */
async function supportMergeChecks() {
  console.log("\njuntar chamados");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asDeveloper = (fn) => as("authenticated", DEVELOPER_ID, fn, { sessionId: DEVELOPER_SESSION });
  const ticket = async (title, createdBy, internal = false) =>
    (
      await db.query(
        `insert into public.support_tickets (title, description, area, created_by, internal) values ($1, 'Descrição do chamado de teste.', 'system', $2, $3) returning id`,
        [title, createdBy, internal],
      )
    ).rows[0].id;
  const mergedInto = async (id) => (await db.query(`select merged_into from public.support_tickets where id = $1`, [id])).rows[0].merged_into;

  const a = await ticket("Botão de enviar acesso", ADMIN_ID);
  const b = await ticket("Mensagem de acesso fixa", ADMIN_ID);
  check(
    await rejects(() => asAdmin(() => db.query(`select public.merge_support_tickets($1, array[$2]::uuid[])`, [a, b])), /forbidden/),
    "o Jota não junta chamados",
  );
  await asDeveloper(() => db.query(`select public.merge_support_tickets($1, array[$2]::uuid[])`, [a, b]));
  check((await mergedInto(b)) === a, "a desenvolvedora junta um chamado no principal");
  const visible = await asAdmin(() => db.query(`select id from public.support_tickets where id = $1`, [b]));
  check(visible.rows.length === 1, "o Jota continua vendo o chamado juntado");
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'mais uma')`, [b])), /ticket_merged/),
    "chamado juntado não recebe resposta nova",
  );
  check(
    await rejects(() => asDeveloper(() => db.query(`select public.merge_support_tickets($1, array[$2]::uuid[])`, [b, a])), /target_merged/),
    "não dá para juntar dentro de um chamado já juntado",
  );
  check(
    await rejects(() => asDeveloper(() => db.query(`select public.merge_support_tickets($1, array[$1]::uuid[])`, [a])), /invalid_sources/),
    "não dá para juntar um chamado nele mesmo",
  );

  const c = await ticket("Tarefa interna da Lay", DEVELOPER_ID, true);
  await asDeveloper(() => db.query(`select public.merge_support_tickets($1, array[$2]::uuid[])`, [c, a]));
  check((await mergedInto(a)) === c && (await mergedInto(b)) === c, "juntar um principal leva junto os que já estavam nele");
  const opened = await db.query(`select internal from public.support_tickets where id = $1`, [c]);
  check(opened.rows[0].internal === false, "principal interno passa a ser visto pelo Jota quando recebe chamado dele");

  check(
    await rejects(() => asAdmin(() => db.query(`select public.unmerge_support_ticket($1)`, [b])), /forbidden/),
    "o Jota não separa chamados",
  );
  await asDeveloper(() => db.query(`select public.unmerge_support_ticket($1)`, [b]));
  const loose = await db.query(`select merged_into, merged_at from public.support_tickets where id = $1`, [b]);
  check(loose.rows[0].merged_into === null && loose.rows[0].merged_at === null, "separar devolve o chamado para a lista");
  await asAdmin(() => db.query(`insert into public.support_replies (ticket_id, body) values ($1, 'Voltou a conversar aqui.')`, [b]));
  check(true, "chamado separado volta a receber resposta");

  await db.query(`delete from public.support_tickets where id = $1`, [c]);
  check((await mergedInto(a)) === null, "apagar o principal solta os chamados juntados nele");
}

async function tagColorChecks() {
  console.log("\ncores das tags");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const upsert = (key, color) =>
    db.query(
      `insert into public.account_tag_colors (tag_key, color) values ($1, $2)
       on conflict (tag_key) do update set color = excluded.color`,
      [key, color],
    );

  await asAdmin(() => upsert("fixed:shop-full", "#2799ff"));
  await asAdmin(() => upsert("tag:nicho quente", "#ff3d8b"));
  await asAdmin(() => upsert("tag:nicho quente", "#10b981"));
  const read = await as("anon", null, () => db.query(`select tag_key, color from public.account_tag_colors order by tag_key`));
  check(read.rows.length === 2 && read.rows[1].color === "#10b981", "vitrine lê as cores e salvar de novo troca a cor");

  check(await rejects(() => as("anon", null, () => upsert("tag:live", "#000000")), /permission denied|row-level security/), "visitante não grava cor");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => upsert("tag:live", "#000000")), /row-level security/),
    "usuário sem acesso a Contas não grava cor",
  );
  check(await rejects(() => asAdmin(() => upsert("tag:live", "red")), /account_tag_colors_color/), "cor fora do formato #rrggbb é recusada");
  check(await rejects(() => asAdmin(() => upsert("tag:Live", "#000000")), /account_tag_colors_key/), "chave com maiúscula é recusada");
  check(await rejects(() => asAdmin(() => upsert("fixed:outra", "#000000")), /account_tag_colors_key/), "tag fixa desconhecida é recusada");

  await asAdmin(() => db.query(`delete from public.account_tag_colors where tag_key = 'fixed:shop-full'`));
  const left = await db.query(`select count(*)::int as n from public.account_tag_colors`);
  check(left.rows[0].n === 1, "tirar a cor apaga só a linha da tag");
}

async function pricingRuleChecks() {
  console.log("\ntabela de preços das contas");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const insert = (platform, category, minFollowers, priceCents) =>
    db.query(
      `insert into public.account_pricing_rules (platform, category, min_followers, price_cents) values ($1, $2, $3, $4) returning id, active`,
      [platform, category, minFollowers, priceCents],
    );

  const pilot = await asAdmin(() => insert("tiktok", "shop_pilot", 1000, 42000));
  await asAdmin(() => insert("tiktok", "shop_full", 2000, 52000));
  check(pilot.rows[0].active === true, "admin cadastra faixa e ela nasce ligada");

  check(await rejects(() => as("anon", null, () => db.query(`select id from public.account_pricing_rules`)), /permission denied/), "visitante não lê a tabela de preços");
  check(await rejects(() => as("anon", null, () => insert("tiktok", "shop_full", 3000, 60000)), /permission denied|row-level security/), "visitante não grava faixa");
  const strangerRead = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.account_pricing_rules`));
  check(strangerRead.rows.length === 0, "usuário sem acesso a Contas não lê a tabela");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => insert("tiktok", "shop_full", 3000, 60000)), /row-level security/),
    "usuário sem acesso a Contas não grava faixa",
  );

  check(await rejects(() => asAdmin(() => insert("tiktok", "shop_pilot", 1000, 45000)), /account_pricing_rules_unique_tier/), "faixa repetida (mesmo tipo e mínimo) é recusada");
  check(await rejects(() => asAdmin(() => insert("instagram", "shop_full", 500, 10000)), /account_pricing_rules_platform_category/), "tipo de outra rede é recusado");
  check(await rejects(() => asAdmin(() => insert("youtube", "youtube", -1, 10000)), /account_pricing_rules_min_followers/), "mínimo negativo é recusado");
  check(await rejects(() => asAdmin(() => insert("youtube", "youtube", 1000, 0)), /account_pricing_rules_price/), "preço zero é recusado");

  const toggled = await asAdmin(() =>
    db.query(`update public.account_pricing_rules set active = false where id = $1 returning active`, [pilot.rows[0].id]),
  );
  check(toggled.rows[0]?.active === false, "admin desliga a faixa");
  await asAdmin(() => db.query(`delete from public.account_pricing_rules`));
  const left = await db.query(`select count(*)::int as n from public.account_pricing_rules`);
  check(left.rows[0].n === 0, "admin apaga as faixas");
}

const AFFILIATE_A = "00000000-0000-0000-0000-0000000af001";
const AFFILIATE_B = "00000000-0000-0000-0000-0000000af002";
const AFFILIATE_C = "00000000-0000-0000-0000-0000000af003";

async function affiliateChecks() {
  console.log("\nafiliados");
  const { createHash } = await import("node:crypto");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asAffiliate = (userId, fn) => as("authenticated", userId, fn);
  // Os testes anteriores gastam o limite do checkout sem IP; aqui cada pedido começa do zero.
  await db.exec(`delete from public.rate_limit_hits; grant usage on schema public to service_role;`);

  // A regra de fábrica (Shop piloto R$ 20) sai aqui para as contas de teste (TikTok de 1.000 seguidores = Shop
  // piloto) seguirem a comissão padrão; affiliateV3Checks cria de novo e testa as regras.
  const seededRule = await db.query(`delete from public.affiliate_commission_rules where affiliate_id is null and category = 'shop_pilot' returning kind, value`);
  check(seededRule.rows.length === 1 && seededRule.rows[0].kind === "fixed" && seededRule.rows[0].value === 2000, "migration já traz a regra Shop piloto R$ 20 para todos");
  const program = await as("anon", null, () => db.query(`select enabled, commission_kind, commission_value, terms from public.affiliate_program`));
  check(program.rows.length === 1 && program.rows[0].enabled === false, "visitante lê as regras do programa (desligado de fábrica)");
  check(
    await rejects(() => as("anon", null, () => db.query(`update public.affiliate_program set enabled = true`)), /permission denied/),
    "visitante não liga o programa",
  );
  const strangerTurnsOn = await as("authenticated", STRANGER_ID, () => db.query(`update public.affiliate_program set enabled = true returning id`));
  check(strangerTurnsOn.rows.length === 0, "usuário sem acesso a Parceiros não mexe no programa");
  await asAdmin(() => db.query(`update public.affiliate_program set enabled = true, commission_kind = 'percent', commission_value = 10, terms = 'Termos do programa v1'`));
  check(
    await rejects(() => asAdmin(() => db.query(`update public.affiliate_program set commission_value = 95`)), /affiliate_program_commission/),
    "comissão acima de 90% é recusada",
  );
  const termsSha = createHash("sha256").update("Termos do programa v1").digest("hex");

  await db.exec(`insert into auth.users (id, email) values
    ('${AFFILIATE_A}', 'ana@exemplo.com'), ('${AFFILIATE_B}', 'bruno@exemplo.com'), ('${AFFILIATE_C}', 'carla@exemplo.com')`);
  const register = (userId, name, document, sha = termsSha, ip = "10.9.0.1", inviteToken = null) =>
    as("service_role", null, () =>
      db.query(`select public.register_affiliate($1, $2, $3, '(84) 99999-0000', $4, $5, $6, $7) as data`, [userId, name, `${name}@exemplo.com`, document, sha, ip, inviteToken]),
    ).then((result) => result.rows[0].data);

  check(
    await rejects(() => as("anon", null, () => db.query(`select public.register_affiliate($1, 'Invasor', 'x@x.com', null, $2, $3, null, null)`, [AFFILIATE_A, cpfFrom("123456789"), termsSha])), /permission denied/),
    "visitante não chama o cadastro direto (só a função do servidor)",
  );
  check(await rejects(() => register(AFFILIATE_A, "Ana Souza", cpfFrom("123456789"), "0".repeat(64)), /outdated_terms/), "cadastro com termos antigos é recusado");
  check(await rejects(() => register(AFFILIATE_A, "Ana Souza", "11111111111"), /invalid_document/), "CPF inválido é recusado");
  check(await rejects(() => register(AFFILIATE_A, "Ana Souza", cpfFrom("12345678").padEnd(14, "0")), /invalid_document/), "CNPJ não serve para afiliado");
  const ana = await register(AFFILIATE_A, "Ána Souza", cpfFrom("123456789"));
  check(ana.status === "pending" && /^ana[0-9a-f]{3}$/.test(ana.code), `cadastro entra pendente, com código ${ana.code}`);
  check(await rejects(() => register(AFFILIATE_C, "Clone", cpfFrom("123456789")), /document_taken/), "o mesmo CPF não cadastra dois afiliados");
  const bruno = await register(AFFILIATE_B, "Bruno Lima", cpfFrom("987654321"));

  const stored = await db.query(`select document, document_encrypted is not null as cifrado from public.affiliates where id = $1`, [ana.id]);
  check(stored.rows[0].document === null && stored.rows[0].cifrado, "CPF do afiliado fica só cifrado");
  check(
    await rejects(() => asAdmin(() => db.query(`select document_encrypted from public.affiliates`)), /permission denied/),
    "nem o painel lê o CPF cifrado direto",
  );
  const own = await asAffiliate(AFFILIATE_A, () => db.query(`select a.id, public.affiliate_document_of(a.id) as cpf from public.affiliates a`));
  check(own.rows.length === 1 && own.rows[0].cpf === cpfFrom("123456789"), "afiliado vê só a própria linha, com o CPF aberto");
  const adminView = await asAdmin(() => db.query(`select public.affiliate_document_of($1) as cpf`, [ana.id]));
  check(adminView.rows[0].cpf === cpfFrom("123456789"), "Jota vê o CPF do afiliado");

  const selfApprove = await asAffiliate(AFFILIATE_A, () => db.query(`update public.affiliates set status = 'approved' returning id`));
  check(selfApprove.rows.length === 0, "afiliado não se aprova sozinho");
  check(
    await rejects(() => asAffiliate(AFFILIATE_A, () => db.query(`update public.affiliates set pix_key = 'x'`)), /permission denied/),
    "afiliado não grava direto na tabela",
  );
  check(
    (await asAffiliate(AFFILIATE_A, () => db.query(`select count(*)::int as n from public.affiliate_account_commissions()`))).rows[0].n === 0,
    "pendente ainda não vê a vitrine de afiliado",
  );
  check((await as("anon", null, () => db.query(`select public.track_affiliate_click($1, null) as data`, [ana.code]))).rows[0].data === null, "link de afiliado pendente não conta clique");

  await asAdmin(() => db.query(`update public.affiliates set status = 'approved' where id in ($1, $2)`, [ana.id, bruno.id]));
  const approved = await db.query(`select approved_at from public.affiliates where id = $1`, [ana.id]);
  check(approved.rows[0].approved_at !== null, "aprovar grava a data da aprovação");

  await asAffiliate(AFFILIATE_A, () => db.query(`select public.update_my_affiliate_profile('Ana Souza', '84 98888-7777', null, 'ana@pix.com')`));
  const profile = await db.query(`select name, whatsapp, pix_key, document_encrypted is not null as cpf from public.affiliates where id = $1`, [ana.id]);
  check(profile.rows[0].pix_key === "ana@pix.com" && profile.rows[0].whatsapp === "84988887777" && profile.rows[0].cpf, "afiliado troca os próprios dados e mantém o CPF");
  check(
    await rejects(() => asAffiliate(AFFILIATE_A, () => db.query(`select public.update_my_affiliate_profile('Ana', null, $1, null)`, [cpfFrom("987654321")])), /document_taken/),
    "afiliado não usa o CPF de outro",
  );

  const accountId = await newAccount("afiliado-link");
  const closedId = await newAccount("afiliado-fechada");
  await asAdmin(() => db.query(`update public.accounts set affiliate_enabled = false where id = $1`, [closedId]));
  const shareable = await asAffiliate(AFFILIATE_A, () => db.query(`select account_id, commission_cents from public.affiliate_account_commissions()`));
  const linkRow = shareable.rows.find((row) => row.account_id === accountId);
  check(linkRow?.commission_cents === 3700 && !shareable.rows.some((row) => row.account_id === closedId), "aprovado vê as contas liberadas com a comissão (10% de R$ 370)");
  check(
    (await as("authenticated", STRANGER_ID, () => db.query(`select count(*)::int as n from public.affiliate_account_commissions()`))).rows[0].n === 0,
    "quem não é afiliado não vê comissão de conta",
  );

  console.log("\nafiliados: link e comissão");
  const click = (await as("anon", null, () => db.query(`select public.track_affiliate_click($1, $2) as data`, [ana.code.toUpperCase(), "afiliado-link"]))).rows[0].data;
  check(typeof click?.click_id === "string" && click.link_days === 36500, "visitante abre o link e recebe o clique permanente");
  const clickRow = await db.query(`select account_id from public.affiliate_clicks where id = $1`, [click.click_id]);
  check(clickRow.rows[0].account_id === accountId, "o clique guarda de qual conta era o link");
  check((await as("anon", null, () => db.query(`select public.track_affiliate_click('naoexiste', null) as data`))).rows[0].data === null, "código desconhecido não conta clique");

  // Testes anteriores publicam Termos novos: o checkout daqui aceita a versão mais recente.
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  const [terms, privacy] = [await latest("terms"), await latest("privacy")];
  const previousConsent = CONSENT;
  CONSENT = `'${terms.version}', '${terms.sha256}', '${privacy.version}', '${privacy.sha256}'`;
  const buyer = (n) => ({ email: `afiliado${n}@exemplo.com`, whatsapp: `1195559000${n}`, document: cpfFrom(`8${n}${n}111333`.slice(0, 9)) });
  const order = (await placeWithCoupon(accountId, buyer(1), "pix", null, null)).rows[0].data;
  const attach = (code, clickId) => as("anon", null, () => db.query(`select public.attach_affiliate_click($1, $2) as ok`, [code, clickId])).then((r) => r.rows[0].ok);
  check(await attach(order.code, click.click_id), "pedido criado pelo link fica com o afiliado");
  check(!(await attach(order.code, click.click_id)), "o pedido não troca de afiliado depois de ligado");
  const commissionOf = (code) => db.query(`select * from public.affiliate_commissions where order_code = $1`, [code]).then((r) => r.rows[0] ?? null);
  check((await commissionOf(order.code)) === null, "sem pagamento, nada de comissão");

  await db.query(`update public.orders set status = 'paid' where code = $1`, [order.code]);
  const pending = await commissionOf(order.code);
  check(pending?.status === "pending" && pending.amount_cents === 3700 && pending.via === "link" && pending.release_at === null, "pago: comissão de R$ 37 pendente, pelo link");
  await db.query(`update public.orders set status = 'delivered' where code = $1`, [order.code]);
  const delivered = await commissionOf(order.code);
  const days = (new Date(delivered.release_at) - Date.now()) / 86_400_000;
  check(delivered.status === "pending" && days > 14 && days <= 15, "entregue: libera quando a garantia acaba (15 dias)");

  const theirs = await asAffiliate(AFFILIATE_A, () => db.query(`select order_code from public.affiliate_commissions`));
  const others = await asAffiliate(AFFILIATE_B, () => db.query(`select order_code from public.affiliate_commissions`));
  check(theirs.rows.length === 1 && others.rows.length === 0, "cada afiliado vê só as próprias comissões");
  check(
    (await as("authenticated", STRANGER_ID, () => db.query(`select count(*)::int as n from public.affiliate_commissions`))).rows[0].n === 0,
    "usuário qualquer não vê comissão",
  );

  const canceledOrder = (await placeWithCoupon(await newAccount("afiliado-cancela"), buyer(2), "pix", null, null)).rows[0].data;
  await attach(canceledOrder.code, click.click_id);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [canceledOrder.code]);
  await db.query(`update public.orders set status = 'canceled' where code = $1`, [canceledOrder.code]);
  const canceled = await commissionOf(canceledOrder.code);
  check(canceled.status === "canceled" && canceled.canceled_reason === "order_canceled", "pedido cancelado cancela a comissão sozinho");

  await asAdmin(() => db.query(`insert into public.coupons (code, kind, value, affiliate_id) values ('BRUNO10', 'percent', 10, $1)`, [bruno.id]));
  const couponOrder = (await placeWithCoupon(await newAccount("afiliado-cupom"), buyer(3), "pix", null, "BRUNO10")).rows[0].data;
  await attach(couponOrder.code, click.click_id);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [couponOrder.code]);
  const byCoupon = await commissionOf(couponOrder.code);
  check(byCoupon.via === "coupon" && byCoupon.affiliate_id === bruno.id && byCoupon.amount_cents === 3330, "cupom do afiliado vence o link e a comissão sai do valor com desconto");

  const selfOrder = (await placeWithCoupon(await newAccount("afiliado-proprio"), { ...buyer(4), document: cpfFrom("123456789") }, "pix", null, null)).rows[0].data;
  await attach(selfOrder.code, click.click_id);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [selfOrder.code]);
  const self = await commissionOf(selfOrder.code);
  check(self.status === "canceled" && self.canceled_reason === "self_purchase", "compra com o CPF do próprio afiliado não rende comissão");

  const closedOrder = (await placeWithCoupon(closedId, buyer(5), "pix", null, null)).rows[0].data;
  await attach(closedOrder.code, click.click_id);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [closedOrder.code]);
  check((await commissionOf(closedOrder.code)) === null, "conta fora do programa não gera comissão");

  const fixedId = await newAccount("afiliado-fixa");
  await asAdmin(() => db.query(`update public.accounts set affiliate_commission_kind = 'fixed', affiliate_commission_value = 5000 where id = $1`, [fixedId]));
  const fixedOrder = (await placeWithCoupon(fixedId, buyer(6), "pix", null, null)).rows[0].data;
  await attach(fixedOrder.code, click.click_id);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [fixedOrder.code]);
  check((await commissionOf(fixedOrder.code)).amount_cents === 5000, "comissão própria da conta (R$ 50 fixo) vale no lugar da padrão");

  const oldOrder = (await placeWithCoupon(await newAccount("afiliado-velho"), buyer(7), "pix", null, null)).rows[0].data;
  await db.query(`update public.orders set created_at = now() - interval '1 hour' where code = $1`, [oldOrder.code]);
  check(!(await attach(oldOrder.code, click.click_id)), "pedido antigo não aceita afiliado depois");

  check(
    await rejects(() => asAffiliate(AFFILIATE_A, () => db.query(`select public.cancel_affiliate_commission($1)`, [pending.id])), /forbidden/),
    "afiliado não cancela comissão",
  );
  await asAdmin(() => db.query(`select public.cancel_affiliate_commission($1)`, [pending.id]));
  check((await commissionOf(order.code)).canceled_reason === "manual", "Jota cancela uma comissão pendente à mão");

  console.log("\nafiliados: mural, ranking e cupom");
  await asAdmin(() => db.query(`insert into public.affiliate_announcements (title, body) values ('Contas novas', 'Chegaram 5 contas de TikTok.')`));
  const muralA = await asAffiliate(AFFILIATE_A, () => db.query(`select title from public.affiliate_announcements`));
  check(muralA.rows.length === 1, "afiliado aprovado lê o mural");
  check(
    await rejects(() => asAffiliate(AFFILIATE_A, () => db.query(`insert into public.affiliate_announcements (title, body) values ('x', 'y')`)), /row-level security/),
    "afiliado não escreve no mural",
  );
  await asAdmin(() => db.query(`update public.affiliates set status = 'suspended' where id = $1`, [bruno.id]));
  const muralB = await asAffiliate(AFFILIATE_B, () => db.query(`select title from public.affiliate_announcements`));
  check(muralB.rows.length === 0, "afiliado suspenso perde o mural");
  check((await asAffiliate(AFFILIATE_B, () => db.query(`select * from public.my_affiliate_coupon()`))).rows.length === 0, "suspenso não vê o cupom");
  await asAdmin(() => db.query(`update public.affiliates set status = 'approved' where id = $1`, [bruno.id]));
  const coupon = await asAffiliate(AFFILIATE_B, () => db.query(`select code from public.my_affiliate_coupon()`));
  check(coupon.rows[0]?.code === "BRUNO10", "afiliado vê o próprio cupom");

  const ranking = await asAffiliate(AFFILIATE_A, () => db.query(`select * from public.affiliate_ranking(30)`));
  const me = ranking.rows.find((row) => row.is_me);
  check(me?.display_name === "Ana S." && ranking.rows.length === 2, "ranking mostra primeiro nome e inicial, e marca quem está vendo");
  check(
    (await as("authenticated", STRANGER_ID, () => db.query(`select count(*)::int as n from public.affiliate_ranking(30)`))).rows[0].n === 0,
    "quem não é afiliado não vê o ranking",
  );
  CONSENT = previousConsent;
}
const AFFILIATE_D = "00000000-0000-0000-0000-0000000af004";
const AFFILIATE_E = "00000000-0000-0000-0000-0000000af005";
const AFFILIATE_F = "00000000-0000-0000-0000-0000000af006";

/** Entrega 3: regras de comissão, convites, pedido de pagamento e saldo como código de compra. */
async function affiliateV3Checks() {
  const { createHash } = await import("node:crypto");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asAffiliate = (userId, fn) => as("authenticated", userId, fn);
  await db.exec(`delete from public.rate_limit_hits;`);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  const [terms, privacy] = [await latest("terms"), await latest("privacy")];
  const previousConsent = CONSENT;
  CONSENT = `'${terms.version}', '${terms.sha256}', '${privacy.version}', '${privacy.sha256}'`;

  const affiliateOf = async (userId) => (await db.query(`select id, code from public.affiliates where user_id = $1`, [userId])).rows[0];
  const ana = await affiliateOf(AFFILIATE_A);
  const bruno = await affiliateOf(AFFILIATE_B);
  const amountFor = async (affiliate, accountId, base) =>
    (await db.query(`select public.affiliate_amount_for($1, $2, $3) as cents`, [affiliate, accountId, base])).rows[0].cents;
  const account = async (slug, followers, price, stats, platform = "tiktok") =>
    (
      await db.query(
        `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
         values ($1, $2::public.platform, 'Conta V3', '@' || $1, $3, $4, $5) returning id`,
        [slug, platform, followers, price, JSON.stringify(stats)],
      )
    ).rows[0].id;
  const released = async (affiliate) => (await db.query(`select public.affiliate_released_cents($1) as cents`, [affiliate])).rows[0].cents;

  console.log("\nafiliados: regras de comissão");
  await asAdmin(() => db.query(`update public.affiliate_program set commission_kind = 'percent', commission_value = 3`));
  check(
    await rejects(
      () => as("authenticated", STRANGER_ID, () => db.query(`insert into public.affiliate_commission_rules (kind, value) values ('fixed', 2000)`)),
      /row-level security|permission denied/,
    ),
    "usuário sem acesso a Parceiros não cria regra de comissão",
  );
  await asAdmin(() => db.query(`insert into public.affiliate_commission_rules (category, kind, value) values ('shop_pilot', 'fixed', 2000)`));
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.affiliate_commission_rules (kind, value) values ('percent', 95)`)), /affiliate_commission_rules_value/),
    "regra acima de 90% é recusada",
  );
  check((await asAffiliate(AFFILIATE_A, () => db.query(`select id from public.affiliate_commission_rules`))).rows.length === 0, "afiliado não lê a tabela de regras");

  const pilot = await account("v3-piloto", 1000, 37000, { likes: 10, following: 0 });
  const full = await account("v3-shop", 2500, 150000, { likes: 10, following: 0 });
  const markedPilot = await account("v3-piloto-marcado", 2500, 150000, { likes: 10, following: 0, shop: "pilot" });
  const monetized = await account("v3-monetizada", 2500, 150000, { likes: 10, following: 0, shop: "none", monetized: true });
  const channel = await account("v3-canal", 5400, 150000, { views: 1, videos: 1, watchHours: 1, monetized: true }, "youtube");
  const categories = await db.query(`select a.id, public.account_stock_category(a) as category from public.accounts a where a.id = any($1)`, [
    [pilot, full, markedPilot, monetized, channel],
  ]);
  const categoryOf = (id) => categories.rows.find((row) => row.id === id)?.category;
  check(
    categoryOf(pilot) === "shop_pilot" &&
      categoryOf(full) === "shop_full" &&
      categoryOf(markedPilot) === "shop_pilot" &&
      categoryOf(monetized) === "tiktok_monetized" &&
      categoryOf(channel) === "youtube",
    "tipo de conta no banco igual ao do site (seguidores, Shop marcado, monetizada, outra rede)",
  );

  check((await amountFor(ana.id, pilot, 37000)) === 2000, "Shop piloto paga R$ 20 para qualquer afiliado (regra de todos)");
  check((await amountFor(ana.id, full, 150000)) === 4500, "sem regra que case, vale a padrão de 3%");
  await asAdmin(() =>
    db.query(`insert into public.affiliate_commission_rules (affiliate_id, min_followers, kind, value) values ($1, 2000, 'fixed', 4000)`, [bruno.id]),
  );
  check((await amountFor(bruno.id, full, 150000)) === 4000, "regra do afiliado (R$ 40 a partir de 2.000 seguidores) vale na conta grande");
  check((await amountFor(bruno.id, pilot, 37000)) === 2000, "conta abaixo do mínimo de seguidores não usa a regra dele (cai na de todos)");
  check((await amountFor(bruno.id, markedPilot, 150000)) === 4000, "regra do afiliado vence a regra de todos na mesma conta");
  check(
    (await amountFor(bruno.id, channel, 150000)) === 4000 && (await amountFor(ana.id, channel, 150000)) === 4500,
    "regra sem tipo vale em qualquer rede; outro afiliado segue nos 3%",
  );
  await asAdmin(() =>
    db.query(`insert into public.affiliate_commission_rules (affiliate_id, category, min_followers, kind, value) values ($1, 'shop_full', 2000, 'fixed', 5000)`, [
      bruno.id,
    ]),
  );
  check((await amountFor(bruno.id, full, 150000)) === 5000 && (await amountFor(bruno.id, channel, 150000)) === 4000, "regra com tipo de conta vence a regra sem tipo");
  await asAdmin(() => db.query(`update public.accounts set affiliate_commission_kind = 'fixed', affiliate_commission_value = 6000 where id = $1`, [pilot]));
  check((await amountFor(ana.id, pilot, 37000)) === 6000, "comissão própria da conta maior que a regra vale a da conta");
  await asAdmin(() => db.query(`update public.accounts set affiliate_commission_kind = null, affiliate_commission_value = null where id = $1`, [pilot]));
  const listed = await asAffiliate(AFFILIATE_A, () =>
    db.query(`select account_id, commission_cents from public.affiliate_account_commissions() where account_id = $1`, [pilot]),
  );
  check(listed.rows[0]?.commission_cents === 2000, "vitrine do afiliado já mostra os R$ 20 da regra");
  const brunoRules = await asAffiliate(AFFILIATE_B, () => db.query(`select mine, category, value from public.my_affiliate_commission_rules()`));
  check(
    brunoRules.rows.length === 3 && brunoRules.rows[0].mine === true && brunoRules.rows.some((row) => !row.mine && row.category === "shop_pilot"),
    "afiliado vê as regras dele e as de todos",
  );
  check(
    (await asAffiliate(AFFILIATE_A, () => db.query(`select mine from public.my_affiliate_commission_rules()`))).rows.every((row) => !row.mine),
    "afiliado não vê a regra de outro",
  );

  console.log("\nafiliados: convite");
  await db.exec(
    `insert into auth.users (id, email) values ('${AFFILIATE_D}', 'gimena@exemplo.com'), ('${AFFILIATE_E}', 'thais@exemplo.com'), ('${AFFILIATE_F}', 'sem@exemplo.com')`,
  );
  const invite = (
    await asAdmin(() =>
      db.query(`insert into public.affiliate_invites (name, whatsapp, email) values ('Gimena Alves', '84999991111', 'gimena@exemplo.com') returning id, token, status`),
    )
  ).rows[0];
  check(/^[A-Za-z0-9_-]{24}$/.test(invite.token) && invite.status === "pending", "convite nasce pendente com um código aleatório de link");
  await asAdmin(() => db.query(`insert into public.affiliate_commission_rules (invite_id, min_followers, kind, value) values ($1, 2000, 'fixed', 4000)`, [invite.id]));
  check((await as("authenticated", STRANGER_ID, () => db.query(`select id from public.affiliate_invites`))).rows.length === 0, "usuário sem acesso a Parceiros não vê os convites");
  check(await rejects(() => as("anon", null, () => db.query(`select id from public.affiliate_invites`)), /permission denied/), "visitante não lê a tabela de convites");
  const previewInvite = (token) => as("anon", null, () => db.query(`select public.affiliate_invite_preview($1) as data`, [token])).then((r) => r.rows[0].data);
  const preview = await previewInvite(invite.token);
  check(
    preview?.name === "Gimena Alves" && preview.whatsapp === "84999991111" && preview.email === "gimena@exemplo.com" && Object.keys(preview).length === 3,
    "link do convite devolve só nome, WhatsApp e e-mail",
  );
  check((await previewInvite("curto")) === null, "código fora do formato não consulta nada");
  check((await previewInvite("A".repeat(24))) === null, "código que não existe devolve vazio");

  const termsText = (await db.query(`select terms from public.affiliate_program`)).rows[0].terms;
  const termsSha = createHash("sha256").update(termsText).digest("hex");
  const register = (userId, name, document, ip, token) =>
    as("service_role", null, () =>
      db.query(`select public.register_affiliate($1, $2, $3, '84999991111', $4, $5, $6, $7) as data`, [
        userId,
        name,
        `${userId.slice(-4)}@exemplo.com`,
        document,
        termsSha,
        ip,
        token,
      ]),
    ).then((result) => result.rows[0].data);

  await asAdmin(() => db.query(`update public.affiliate_program set enabled = false`));
  check(await rejects(() => register(AFFILIATE_F, "Sem Convite", cpfFrom("333444555"), "10.9.3.1", null), /program_closed/), "programa fechado recusa cadastro sem convite");
  const gimena = await register(AFFILIATE_D, "Gimena Alves", cpfFrom("111222333"), "10.9.3.2", invite.token);
  check(gimena.status === "approved", "convite vale mesmo com o programa fechado e já entra aprovado");
  const moved = await db.query(`select invite_id from public.affiliate_commission_rules where affiliate_id = $1 and value = 4000 and min_followers = 2000`, [gimena.id]);
  check(moved.rows.length === 1 && moved.rows[0].invite_id === null, "as regras do convite passam para a afiliada nova");
  const claimed = await db.query(`select status, claimed_affiliate_id from public.affiliate_invites where id = $1`, [invite.id]);
  check(claimed.rows[0].status === "claimed" && claimed.rows[0].claimed_affiliate_id === gimena.id, "convite fica marcado como aceito");
  check((await amountFor(gimena.id, full, 150000)) === 4000, "a regra combinada no convite já vale nas vendas dela");
  check(await rejects(() => register(AFFILIATE_F, "Outra Pessoa", cpfFrom("333444555"), "10.9.3.3", invite.token), /invalid_invite/), "convite aceito não serve de novo");
  check((await previewInvite(invite.token)) === null, "convite aceito some do link");
  check((await db.query(`select id from public.notifications where title = 'Convite de afiliado aceito'`)).rows.length === 1, "o Jota recebe o aviso de convite aceito");

  const withCommission = (
    await asAdmin(() => db.query(`insert into public.affiliate_invites (name, commission_kind, commission_value) values ('Thais Rocha', 'fixed', 5000) returning id, token`))
  ).rows[0];
  const thais = await register(AFFILIATE_E, "Thais Rocha", cpfFrom("222333444"), "10.9.3.4", withCommission.token);
  const thaisRow = await db.query(`select commission_kind, commission_value, status from public.affiliates where id = $1`, [thais.id]);
  check(
    thaisRow.rows[0].commission_kind === "fixed" && thaisRow.rows[0].commission_value === 5000 && thaisRow.rows[0].status === "approved",
    "comissão própria do convite é copiada para a afiliada",
  );
  const revoked = (await asAdmin(() => db.query(`insert into public.affiliate_invites (name) values ('Cancelado') returning id, token`))).rows[0];
  await asAdmin(() => db.query(`update public.affiliate_invites set status = 'revoked' where id = $1`, [revoked.id]));
  check(await rejects(() => register(AFFILIATE_F, "Cancelado", cpfFrom("333444555"), "10.9.3.5", revoked.token), /invalid_invite/), "convite cancelado não cadastra");
  check(
    (await asAdmin(() => db.query(`update public.affiliate_invites set status = 'pending' where id = $1 returning id`, [invite.id]))).rows.length === 0,
    "convite aceito não volta a valer pelo painel",
  );
  await asAdmin(() => db.query(`update public.affiliate_program set enabled = true`));

  console.log("\nafiliados: pedido de pagamento");
  const buyer = (n) => ({ email: `v3comprador${n}@exemplo.com`, whatsapp: `1195558100${n}`, document: cpfFrom(`7${n}${n}222444`.slice(0, 9)) });
  const sellFor = async (affiliate, accountId, n) => {
    const click = (await as("anon", null, () => db.query(`select public.track_affiliate_click($1, null) as data`, [affiliate.code]))).rows[0].data;
    const order = (await placeWithCoupon(accountId, buyer(n), "pix", null, null)).rows[0].data;
    await as("anon", null, () => db.query(`select public.attach_affiliate_click($1, $2)`, [order.code, click.click_id]));
    await db.query(`update public.orders set status = 'paid' where code = $1`, [order.code]);
    await db.query(`update public.orders set status = 'delivered', delivered_at = now() where code = $1`, [order.code]);
    return (await db.query(`select id, amount_cents from public.affiliate_commissions where order_code = $1`, [order.code])).rows[0];
  };
  const tiktokSale = (slug) => account(slug, 1000, 37000, { likes: 1, following: 0 });
  const first = await sellFor(gimena, await tiktokSale("v3-venda-1"), 1);
  const second = await sellFor(gimena, await tiktokSale("v3-venda-2"), 2);
  check(first?.amount_cents === 2000 && second?.amount_cents === 2000, "venda de Shop piloto gera a comissão de R$ 20 da regra");
  const requestPayout = () => asAffiliate(AFFILIATE_D, () => db.query(`select public.request_affiliate_payout() as at`));
  check(await rejects(requestPayout, /nothing_to_pay/), "na garantia ainda não dá para pedir pagamento");
  await db.query(`update public.affiliate_commissions set release_at = now() - interval '1 minute' where id in ($1, $2)`, [first.id, second.id]);
  check((await released(gimena.id)) === 4000, "garantia acabou: R$ 40 liberados, sem esperar lote");
  await requestPayout();
  const requested = await db.query(`select payout_requested_at from public.affiliates where id = $1`, [gimena.id]);
  const notice = await db.query(`select body, link from public.notifications where title = 'Afiliado pediu pagamento'`);
  check(
    requested.rows[0].payout_requested_at !== null && notice.rows[0]?.link === "/admin/parceiros?aba=pagamentos" && notice.rows[0].body.includes("R$ 40,00"),
    "afiliado pede o pagamento e o Jota recebe o aviso com o valor",
  );
  check(await rejects(requestPayout, /payout_already_requested/), "só um pedido de pagamento a cada 24 horas");
  check(await rejects(() => asAffiliate(AFFILIATE_F, () => db.query(`select public.request_affiliate_payout()`)), /not_affiliate/), "quem não é afiliado não pede pagamento");
  const payout = (await asAdmin(() => db.query(`select public.pay_affiliate_commissions($1, $2, 'Pix') as id`, [gimena.id, [first.id]]))).rows[0].id;
  const cleared = await db.query(`select payout_requested_at from public.affiliates where id = $1`, [gimena.id]);
  check(typeof payout === "string" && cleared.rows[0].payout_requested_at === null, "pagar limpa o pedido de pagamento");
  check((await released(gimena.id)) === 2000, "o que não foi pago continua liberado");

  console.log("\nafiliados: saldo para comprar conta");
  const third = await sellFor(gimena, await tiktokSale("v3-venda-3"), 3);
  await db.query(`update public.affiliate_commissions set release_at = now() - interval '1 minute' where id = $1`, [third.id]);
  const createBalance = () => asAffiliate(AFFILIATE_D, () => db.query(`select * from public.create_affiliate_balance_coupon()`)).then((r) => r.rows[0]);
  const coupon = await createBalance();
  check(
    coupon.code.startsWith(`SALDO${gimena.code.toUpperCase()}`) && /^[A-Z0-9_-]{3,30}$/.test(coupon.code) && coupon.value === 4000,
    `saldo de R$ 40 vira o código ${coupon.code}`,
  );
  const reserved = await db.query(`select count(*)::int as n from public.affiliate_commissions where affiliate_id = $1 and balance_coupon_id is not null`, [gimena.id]);
  check(reserved.rows[0].n === 2, "as comissões do saldo ficam reservadas no código");
  check((await createBalance()).code === coupon.code, "gerar de novo devolve o mesmo código");
  check((await released(gimena.id)) === 0, "saldo reservado sai do liberado para Pix");
  check(
    await rejects(() => asAdmin(() => db.query(`select public.pay_affiliate_commissions($1, $2, null)`, [gimena.id, [second.id]])), /commissions_not_payable/),
    "Paguei ignora comissão reservada no código de saldo",
  );
  const stored = await db.query(`select kind, max_uses, affiliate_balance_of, affiliate_id from public.coupons where code = $1`, [coupon.code]);
  check(
    stored.rows[0].kind === "fixed" && stored.rows[0].max_uses === 1 && stored.rows[0].affiliate_balance_of === gimena.id && stored.rows[0].affiliate_id === null,
    "código de saldo é desconto fixo de uso único, sem contar venda para ninguém",
  );
  check(
    (await asAffiliate(AFFILIATE_A, () => db.query(`select * from public.my_affiliate_balance_coupon()`))).rows.length === 0,
    "outro afiliado não vê o código de saldo dela",
  );

  await asAffiliate(AFFILIATE_D, () => db.query(`select public.cancel_affiliate_balance_coupon()`));
  const afterCancel = await db.query(`select active from public.coupons where code = $1`, [coupon.code]);
  check(afterCancel.rows[0].active === false && (await released(gimena.id)) === 4000, "cancelar o código desliga e devolve o saldo");
  const again = await createBalance();
  check(again.code !== coupon.code && again.value === 4000, "depois de cancelar, gera um código novo");

  const cheap = await account("v3-barata", 1000, 4200, { likes: 1, following: 0 });
  const tooBig = (await as("anon", null, () => db.query(`select public.preview_coupon($1, $2) as data`, [again.code, cheap]), { ip: "10.9.4.1" })).rows[0].data;
  check(tooBig.error === "balance_exceeds_price", "saldo maior que a conta é recusado na prévia (balance_exceeds_price)");
  check(await rejects(() => placeWithCoupon(cheap, buyer(4), "pix", null, again.code), /balance_exceeds_price/), "checkout também recusa saldo maior que a conta");

  const target = await tiktokSale("v3-compra");
  const purchase = (await placeWithCoupon(target, buyer(5), "pix", null, again.code)).rows[0].data;
  check(purchase.total_cents === 33000 && purchase.discount_cents === 4000, "compra com o saldo paga só a diferença (R$ 370 - R$ 40)");
  check(
    await rejects(() => asAffiliate(AFFILIATE_D, () => db.query(`select public.cancel_affiliate_balance_coupon()`)), /balance_coupon_in_use/),
    "código usado num pedido aberto não pode ser cancelado",
  );
  await db.query(`update public.orders set status = 'paid' where code = $1`, [purchase.code]);
  const used = await db.query(
    `select id, amount_cents, commissions_count, pix_key, note from public.affiliate_payouts where affiliate_id = $1 and coupon_id is not null`,
    [gimena.id],
  );
  check(
    used.rows.length === 1 &&
      used.rows[0].amount_cents === 4000 &&
      used.rows[0].commissions_count === 2 &&
      used.rows[0].pix_key === null &&
      used.rows[0].note === `Usado na compra ${purchase.code}`,
    'pedido pago com o saldo vira pagamento "Usado na compra", sem Pix',
  );
  const paidNow = await db.query(`select count(*)::int as n from public.affiliate_commissions where payout_id = $1 and status = 'paid'`, [used.rows[0].id]);
  check(paidNow.rows[0].n === 2, "as comissões reservadas ficam pagas nesse pagamento");
  check((await db.query(`select active from public.coupons where code = $1`, [again.code])).rows[0].active === false, "o código de saldo é desligado depois do uso");
  check((await asAffiliate(AFFILIATE_D, () => db.query(`select * from public.my_affiliate_balance_coupon()`))).rows.length === 0, "painel não mostra mais código depois da compra");
  check(
    await rejects(() => asAdmin(() => db.query(`select public.undo_affiliate_payout($1)`, [used.rows[0].id])), /payout_is_purchase/),
    "saldo usado em compra não se desfaz pelo Pagamentos",
  );
  check(await rejects(createBalance, /balance_too_low/), "sem saldo liberado não gera código");

  const fourth = await sellFor(gimena, await tiktokSale("v3-venda-4"), 6);
  const fifth = await sellFor(gimena, await tiktokSale("v3-venda-5"), 7);
  await db.query(`update public.affiliate_commissions set release_at = now() - interval '1 minute' where id in ($1, $2)`, [fourth.id, fifth.id]);
  const late = await createBalance();
  await asAdmin(() => db.query(`select public.cancel_affiliate_commission($1)`, [fourth.id]));
  const afterRefund = await db.query(`select active from public.coupons where code = $1`, [late.code]);
  const freed = await db.query(`select balance_coupon_id from public.affiliate_commissions where id = $1`, [fifth.id]);
  check(afterRefund.rows[0].active === false && freed.rows[0].balance_coupon_id === null, "comissão reservada cancelada desliga o código e solta o resto do saldo");

  check((await db.query(`select min_withdrawal_cents from public.affiliate_program`)).rows[0].min_withdrawal_cents === 100, "saque mínimo passa a R$ 1,00 (qualquer venda)");
  CONSENT = previousConsent;
}

/** IA do WhatsApp: configuração pelo painel, conversas escritas só pelas funções e registro atômico da mensagem. */
async function whatsappAiChecks() {
  console.log("\natendimento com IA do WhatsApp");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asService = (fn) => as("service_role", null, fn);
  const register = (phone, body, waId, name = "Bia") =>
    asService(() => db.query(`select * from public.whatsapp_register_inbound($1, $2, $3, $4)`, [phone, name, body, waId]));

  const ai = await asAdmin(() => db.query(`select ai_enabled, ai_schedule, business_days from public.whatsapp_settings`));
  check(ai.rows[0]?.ai_enabled === false && ai.rows[0]?.ai_schedule === "always", "IA começa desligada e respondendo 24h");
  await asAdmin(() =>
    db.query(`update public.whatsapp_settings set ai_enabled = true, ai_tone = 'Direto', ai_schedule = 'off_hours', business_days = '{1,2,3}', ignored_numbers = '{5527999998888}'`),
  );
  check((await db.query(`select ai_tone from public.whatsapp_settings`)).rows[0].ai_tone === "Direto", "painel salva a configuração da IA");
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_settings set business_start = '19:00', business_end = '08:00'`)), /whatsapp_business_hours/),
    "horário que fecha antes de abrir é recusado",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_settings set ignored_numbers = '{abc}'`)), /ignored_numbers/),
    "número ignorado fora do formato é recusado",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_settings set business_days = '{7}'`)), /business_days/),
    "dia da semana inexistente é recusado",
  );

  const faq = await asAdmin(() => db.query(`select question from public.whatsapp_faq order by position`));
  check(faq.rows.length >= 5 && faq.rows[0].question === "Como recebo a conta?", "perguntas frequentes já vêm com as do site");
  await asAdmin(() => db.query(`insert into public.whatsapp_faq (question, answer, position) values ('Aceita boleto?', 'Não, só Pix e cartão.', 99)`));
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`insert into public.whatsapp_faq (question, answer) values ('Oi?', 'Oi')`)), /row-level security|permission denied/),
    "quem não tem Automação não mexe nas perguntas",
  );
  check(await rejects(() => as("anon", null, () => db.query(`select id from public.whatsapp_faq`)), /permission denied/), "visitante não lê as perguntas");

  await db.query(`grant usage on schema public to service_role`);
  await db.query(`grant select, insert, update, delete on all tables in schema public to service_role`);
  const first = (await register("5527911112222", "Oi, tem conta de TikTok?", "wamid.1")).rows[0];
  check(first.is_new === true && first.duplicate === false && first.handler === "ai" && first.unread_count === 1, "primeira mensagem cria o contato com a IA atendendo");
  const again = (await register("5527911112222", "Oi, tem conta de TikTok?", "wamid.1")).rows[0];
  check(again.duplicate === true, "a Meta reenviando o mesmo evento não grava de novo");
  const second = (await register("5527911112222", "Até 400 reais", "wamid.2")).rows[0];
  check(second.is_new === false && second.unread_count === 2, "mensagem seguida soma no contador");
  const chat = await asAdmin(() => db.query(`select direction, author from public.whatsapp_chat where contact_id = $1`, [first.contact_id]));
  check(chat.rows.length === 2 && chat.rows.every((row) => row.direction === "in" && row.author === "customer"), "conversa guarda as mensagens do cliente");

  const buyerAccount = (await db.query(`select id from public.accounts limit 1`)).rows[0].id;
  await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at)
     values ('JD-WAAI01', $1, '@conta.ia', 'IA', 'tiktok', 'Comprador', 'c@exemplo.com', '27933334444', 'pix', 37000, 'delivered', now())`,
    [buyerAccount],
  );
  const buyer = (await register("5527933334444", "Recebi, obrigado", "wamid.3", "Comprador")).rows[0];
  const buyerKind = await asAdmin(() => db.query(`select kind from public.whatsapp_contacts where id = $1`, [buyer.contact_id]));
  check(buyerKind.rows[0]?.kind === "customer", "quem já comprou com esse WhatsApp entra como cliente");

  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.whatsapp_chat (contact_id, direction, author, body) values ($1, 'out', 'staff', 'oi')`, [first.contact_id])), /permission denied/),
    "painel não grava mensagem direto (só pela função)",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_contacts set opted_out = false where id = $1`, [first.contact_id])), /permission denied/),
    "painel não desfaz o pedido de parar do cliente",
  );
  await asAdmin(() => db.query(`update public.whatsapp_contacts set handler = 'staff', unread_count = 0, kind = 'affiliate' where id = $1`, [first.contact_id]));
  const changed = await asAdmin(() => db.query(`select handler, unread_count, kind from public.whatsapp_contacts where id = $1`, [first.contact_id]));
  check(changed.rows[0]?.handler === "staff" && changed.rows[0]?.unread_count === 0 && changed.rows[0]?.kind === "affiliate", "painel assume, marca como lido e muda o tipo");
  check(
    await rejects(() => asAdmin(() => db.query(`select * from public.whatsapp_register_inbound('5511900000000', null, 'x', null)`)), /permission denied/),
    "painel não chama o registro de mensagem recebida",
  );
  check(
    (await as("authenticated", STRANGER_ID, () => db.query(`select id from public.whatsapp_contacts`))).rows.length === 0,
    "quem não tem Automação não vê as conversas",
  );

  await db.query(`insert into public.notifications (kind, title, link) values ('whatsapp', 'Bia está esperando você no WhatsApp', '/admin/whatsapp?c=x')`);
  check((await asAdmin(() => db.query(`select id from public.notifications where kind = 'whatsapp' and title like 'Bia%'`))).rows.length === 1, "aviso de WhatsApp aparece para o Jota");
}

/** Proteções antes de ligar: número sem o nono dígito, aviso que não saiu e LGPD das conversas. */
async function whatsappSafeguardChecks() {
  console.log("\nproteções do WhatsApp");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const asService = (fn) => as("service_role", null, fn);
  const register = (phone, body, waId) =>
    asService(() => db.query(`select * from public.whatsapp_register_inbound($1, 'Teste', $2, $3)`, [phone, body, waId]));

  const keys = await db.query(
    `select public.whatsapp_phone_key('27999998888') as a, public.whatsapp_phone_key('5527999998888') as b, public.whatsapp_phone_key('552799998888') as c`,
  );
  check(keys.rows[0].a === keys.rows[0].b && keys.rows[0].b === keys.rows[0].c, "mesmo celular com ou sem 55 e nono dígito vira a mesma chave");

  const account = (await db.query(`select id from public.accounts limit 1`)).rows[0].id;
  await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at)
     values ('JD-WASF01', $1, '@conta.prot', 'Prot', 'tiktok', 'Lia Souza', 'lia@exemplo.com', '27966667777', 'pix', 37000, 'delivered', now())`,
    [account],
  );
  const noNine = (await register("552766667777", "Oi", "wamid.sf1")).rows[0];
  const kind = await asAdmin(() => db.query(`select kind from public.whatsapp_contacts where id = $1`, [noNine.contact_id]));
  check(kind.rows[0]?.kind === "customer", "cliente que chega sem o nono dígito é reconhecido como cliente");

  await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at)
     values ('JD-WASF02', $1, '@conta.fila', 'Fila', 'tiktok', 'Rui Lima', 'rui@exemplo.com', '27955554444', 'pix', 37000, 'paid', now())`,
    [account],
  );
  await db.query(
    `insert into public.whatsapp_messages (order_id, kind, to_phone, status, created_at)
     select id, 'payment_confirmed', '5527955554444', 'queued', now() - interval '40 minutes' from public.orders where code = 'JD-WASF02'`,
  );
  await db.query(`select public.whatsapp_alert_pending_access()`);
  const stuck = await db.query(`select body from public.notifications where title = 'Aviso de pagamento não saiu: JD-WASF02'`);
  check(stuck.rows.length === 1 && stuck.rows[0].body.includes("Rui"), "aviso de pagamento parado na fila vira alerta para o Jota");

  const gone = (await asAdmin(() => db.query(`select public.anonymize_data_subject('27966667777') as data`))).rows[0].data;
  const left = await db.query(`select id from public.whatsapp_contacts where id = $1`, [noNine.contact_id]);
  check(gone.deleted_whatsapp_conversations === 1 && left.rows.length === 0, "apagar os dados do titular apaga a conversa do WhatsApp (mesmo sem o nono dígito)");

  const old = (await register("5527922223333", "Oi, faz tempo", "wamid.sf2")).rows[0];
  await db.query(`update public.whatsapp_contacts set last_message_at = now() - interval '13 months' where id = $1`, [old.contact_id]);
  const fresh = (await register("5527922224444", "Oi, hoje", "wamid.sf3")).rows[0];
  const retention = (await asAdmin(() => db.query(`select public.apply_retention_policy() as data`))).rows[0].data;
  const remaining = await db.query(`select id from public.whatsapp_contacts where id in ($1, $2)`, [old.contact_id, fresh.contact_id]);
  check(
    retention.deleted_whatsapp_conversations === 1 && remaining.rows.length === 1 && remaining.rows[0].id === fresh.contact_id,
    "retenção apaga conversa parada há mais de 12 meses e mantém a recente",
  );
}

/** Lembrete de pedido não pago e pós-venda: o que o agendador põe na fila. */
async function whatsappFollowUpChecks() {
  console.log("\nlembrete e pós-venda do WhatsApp");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const run = async () => (await db.query(`select public.whatsapp_queue_followups() as n`)).rows[0].n;
  const queued = async (code, kind) =>
    (await db.query(`select m.to_phone from public.whatsapp_messages m join public.orders o on o.id = m.order_id where o.code = $1 and m.kind = $2`, [code, kind])).rows;
  const order = async (code, status, whatsapp, timing, cart = null) => {
    const account = await newAccount(`fu-${code.toLowerCase()}`);
    await db.query(
      `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at, delivered_at, cart_code)
       values ($1, $2, '@' || lower($1), 'FU', 'tiktok', 'Nina Reis', 'nina@exemplo.com', $3, 'pix', 37000, $4::public.order_status, now() + $5::interval, case when $4::text = 'delivered' then now() - $5::interval end, $6)`,
      [code, account, whatsapp, status, timing, cart],
    );
  };

  const off = await asAdmin(() => db.query(`select payment_reminder, after_sale from public.whatsapp_settings`));
  check(off.rows[0].payment_reminder === false && off.rows[0].after_sale === false, "lembrete e pós-venda começam desligados");
  await order("JD-FUP001", "awaiting_payment", "27981110001", "10 minutes");
  check((await run()) === 0, "desligados, nada entra na fila");

  await asAdmin(() => db.query(`update public.whatsapp_settings set payment_reminder = true, reminder_minutes = 15, after_sale = true, after_sale_days = 3`));
  check(
    await rejects(() => asAdmin(() => db.query(`update public.whatsapp_settings set reminder_minutes = 500`)), /check constraint/),
    "prazo do lembrete fora do limite é recusado",
  );
  await order("JD-FUP002", "awaiting_payment", "27981110002", "50 minutes");
  await order("JD-FUP003", "delivered", "27981110003", "3 days 6 hours");
  await order("JD-FUP004", "delivered", "27981110004", "10 days");
  await order("JD-FUP005", "awaiting_payment", "27981110005", "10 minutes", "JD-FUP999");
  await order("JD-FUP006", "awaiting_payment", "27981110006", "10 minutes");
  await db.query(`insert into public.whatsapp_contacts (phone, opted_out) values ('552781110006', true)`);

  const before = (await db.query(`select count(*)::int as n from net.requests`)).rows[0].n;
  check((await run()) === 2, "entram só o lembrete perto de vencer e o pós-venda no prazo");
  check((await queued("JD-FUP001", "payment_reminder"))[0]?.to_phone === "5527981110001", "lembrete vai para o número do pedido com o 55");
  check((await queued("JD-FUP003", "after_sale")).length === 1, "pós-venda sai no dia certo depois da entrega");
  check((await queued("JD-FUP002", "payment_reminder")).length === 0, "reserva longe de vencer ainda não recebe lembrete");
  check((await queued("JD-FUP004", "after_sale")).length === 0, "entrega antiga não recebe pós-venda atrasado");
  check((await queued("JD-FUP005", "payment_reminder")).length === 0, "conta de carrinho que não é a principal não recebe lembrete");
  check((await queued("JD-FUP006", "payment_reminder")).length === 0, "quem escreveu parar (mesmo sem o nono dígito) não recebe");
  check((await db.query(`select count(*)::int as n from net.requests`)).rows[0].n === before + 2, "cada mensagem da fila chama a whatsapp-send");
  check((await run()) === 0, "a próxima rodada não repete o mesmo pedido");
  check(await rejects(() => asAdmin(() => db.query(`select public.whatsapp_queue_followups()`)), /permission denied/), "painel não dispara a fila");
  await asAdmin(() => db.query(`update public.whatsapp_settings set payment_reminder = false, after_sale = false`));

  // Relatório: venda de quem conversou antes de comprar conta; quem comprou antes de conversar, não.
  await db.query(`insert into public.whatsapp_contacts (phone, created_at) values ('5527981119999', now() - interval '2 days')`);
  await order("JD-FUP007", "paid", "27981119999", "1 hour");
  await db.query(`update public.whatsapp_messages set status = 'sent' where kind = 'payment_reminder'`);
  await db.query(`update public.orders set status = 'paid' where code = 'JD-FUP001'`);
  const report = (await asAdmin(() => db.query(`select public.whatsapp_report(30) as data`))).rows[0].data;
  check(report.days === 30 && report.conversations >= 1 && report.received >= report.conversations, "relatório conta as conversas do período");
  check(report.chat_sales === 1 && report.chat_sales_cents === 37000, "venda de quem conversou antes de comprar entra no relatório");
  check(report.reminders_sent === 1 && report.reminders_paid === 1, "lembrete que virou pagamento aparece no relatório");
  check(await rejects(() => asAdmin(() => db.query(`select public.whatsapp_report(15)`)), /invalid_period/), "período fora de 7, 30 ou 90 é recusado");
  check(await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.whatsapp_report(7)`)), /forbidden/), "quem não tem Automação não vê o relatório");
}

async function whatsappFlowChecks() {
  console.log("\nfluxos do WhatsApp");
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
  const graph = JSON.stringify({ nodes: [{ id: "inicio", type: "start", position: { x: 0, y: 0 }, data: { trigger: "first_contact", keywords: [] } }], edges: [] });

  const created = await asAdmin(() => db.query(`insert into public.whatsapp_flows (name, graph) values ('Atendimento', $1) returning id, enabled`, [graph]));
  const flowId = created.rows[0].id;
  check(created.rows[0].enabled === false, "fluxo novo nasce desligado");
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.whatsapp_flows (name, graph) values ('Ruim', '{"nodes": {}}')`)), /check constraint|whatsapp_flows/),
    "grafo fora do formato é recusado",
  );
  check(
    await rejects(() => asAdmin(() => db.query(`insert into public.whatsapp_flows (name) values ('   ')`)), /check constraint|whatsapp_flows/),
    "fluxo sem nome é recusado",
  );
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`insert into public.whatsapp_flows (name) values ('X')`)), /row-level security|permission denied/),
    "quem não tem Automação não cria fluxo",
  );
  check(await rejects(() => as("anon", null, () => db.query(`select id from public.whatsapp_flows`)), /permission denied/), "visitante não lê os fluxos");

  await asAdmin(() => db.query(`update public.whatsapp_flows set enabled = true where id = $1`, [flowId]));
  const enabled = await asAdmin(() => db.query(`select enabled from public.whatsapp_flows where id = $1`, [flowId]));
  check(enabled.rows[0]?.enabled === true, "o Jota liga o fluxo e ele entra no roteiro da IA");
  await asAdmin(() => db.query(`delete from public.whatsapp_flows where id = $1`, [flowId]));
  check((await db.query(`select count(*)::int as total from public.whatsapp_flows`)).rows[0].total === 0, "o Jota apaga o fluxo");
}

let refundSeq = 0;

/** Pedido pago (Pix confirmado) da conta, inserido direto: o reembolso só olha o pedido, as cobranças e a conta. */
async function refundPaidOrder(accountId, total, { cartCode = null, paidCents = null } = {}) {
  refundSeq += 1;
  const code = `JD-RFD${String(refundSeq).padStart(3, "0")}`;
  const row = await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, payment_method, total_cents, status, expires_at, cart_code)
     values ($1, $2, '@conta', 'Conta', 'tiktok', 'Cliente Reembolso', 'c@exemplo.com', 'pix', $3, 'awaiting_payment', now() + interval '10 minutes', $4) returning id`,
    [code, accountId, total, cartCode],
  );
  const orderId = row.rows[0].id;
  await db.query(`update public.accounts set status = 'reserved', reserved_until = now() + interval '10 minutes' where id = $1`, [accountId]);
  await db.query(`insert into public.order_payments (order_id, position, method, provider, amount_cents) values ($1, 1, 'pix', 'c6', $2)`, [orderId, total]);
  await as("authenticated", ADMIN_ID, () =>
    db.query(`update public.order_payments set status = 'paid', paid_amount_cents = $2 where order_id = $1`, [orderId, paidCents ?? total]),
  );
  return code;
}

async function refundChecks() {
  console.log("\nreembolso de venda");
  const refund = (code, cents, restock, note = null, user = ADMIN_ID) =>
    as("authenticated", user, () => db.query(`select public.refund_order($1, $2, $3, $4) as restocked`, [code, cents, restock, note])).then(
      (result) => result.rows[0].restocked,
    );
  const setStatus = (code, status) => as("authenticated", ADMIN_ID, () => db.query(`update public.orders set status = $2 where code = $1`, [code, status]));
  const orderOf = async (code) =>
    (await db.query(`select status, refunded_at, refund_amount_cents, refund_note from public.orders where code = $1`, [code])).rows[0];
  const accountStatus = async (id) => (await db.query(`select status from public.accounts where id = $1`, [id])).rows[0].status;
  const soldTotal = async () => (await db.query(`select public.sold_accounts_total() as n`)).rows[0].n;

  const accountId = await newAccount("reembolso-um");
  const code = await refundPaidOrder(accountId, 37000);
  const soldBefore = await soldTotal();
  check(await rejects(() => refund(code, 37000, true, null, STRANGER_ID), /forbidden/), "usuário sem permissão de pedidos não reembolsa");
  check(await rejects(() => as("anon", null, () => db.query(`select public.refund_order($1, 100, true, null)`, [code])), /permission denied/), "visitante não reembolsa");
  check(await rejects(() => refund(code, 37001, true), /invalid_amount/), "reembolso acima do cobrado é recusado");
  check(await rejects(() => refund(code, 100, true, "x".repeat(281)), /invalid_note/), "observação do reembolso longa demais é recusada");

  check((await refund(code.toLowerCase(), 20000, true, "  cliente desistiu  ")) === true, "reembolso parcial devolve a conta para a vitrine");
  const refunded = await orderOf(code);
  check(
    refunded.status === "paid" && refunded.refunded_at !== null && refunded.refund_amount_cents === 20000 && refunded.refund_note === "cliente desistiu",
    "pedido segue pago, com data, valor e observação do reembolso",
  );
  check((await accountStatus(accountId)) === "available", "conta reembolsada fica disponível");
  const expense = (
    await db.query(
      `select category::text as category, amount_cents, account_id, notes, spent_on = (now() at time zone 'America/Sao_Paulo')::date as today
       from public.expenses where description = $1`,
      [`Reembolso do pedido ${code}`],
    )
  ).rows[0];
  check(
    expense?.category === "refund" && expense.amount_cents === 20000 && expense.account_id === accountId && expense.notes === "cliente desistiu" && expense.today,
    "valor reembolsado vira despesa Reembolsos de hoje, ligada à conta",
  );
  check((await soldTotal()) === soldBefore - 1, "venda reembolsada sai do contador de contas vendidas");
  check(await rejects(() => refund(code, 100, true), /refund_not_allowed/), "pedido não é reembolsado duas vezes");

  await setStatus(code, "delivered");
  check((await orderOf(code)).status === "paid" && (await accountStatus(accountId)) === "available", "venda reembolsada não muda mais de status");
  const resale = await refundPaidOrder(accountId, 37000);
  await setStatus(resale, "canceled");
  check((await accountStatus(accountId)) === "available", "venda reembolsada não segura a conta quando a revenda é cancelada");
  const items = await db.query(`select code from public.whatsapp_delivery_items((select id from public.orders where code = $1))`, [code]);
  check(items.rows.length === 0, "conta reembolsada não vai na mensagem de acesso");

  const deliveredAccount = await newAccount("reembolso-entregue");
  const delivered = await refundPaidOrder(deliveredAccount, 37000);
  await setStatus(delivered, "delivered");
  check((await refund(delivered, 37000, false)) === false, "reembolso sem volta da conta");
  check((await accountStatus(deliveredAccount)) === "sold" && (await orderOf(delivered)).status === "delivered", "conta entregue continua vendida e o pedido entregue");

  const cardAccount = await newAccount("reembolso-juros");
  const withInterest = await refundPaidOrder(cardAccount, 37000, { paidCents: 39000 });
  check(await rejects(() => refund(withInterest, 39001, true), /invalid_amount/), "reembolso passa do que o cliente pagou com juros");
  check((await refund(withInterest, 39000, true)) === true, "fora do carrinho o teto é o que o cliente pagou");
  const cartMember = await refundPaidOrder(await newAccount("reembolso-carrinho"), 15000, { cartCode: "JD-CARRIN" });
  check(await rejects(() => refund(cartMember, 15001, true), /invalid_amount/), "no carrinho o teto é o total da conta");

  const busyAccount = await newAccount("reembolso-ocupada");
  const first = await refundPaidOrder(busyAccount, 37000);
  await refundPaidOrder(busyAccount, 37000);
  check((await refund(first, 37000, true)) === false && (await accountStatus(busyAccount)) === "reserved", "conta segurada por outro pedido pago não volta");

  const lateAccount = await newAccount("reembolso-estornado");
  const late = await refundPaidOrder(lateAccount, 37000);
  check(await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.mark_order_refunded($1)`, [late])), /refund_not_needed/), "pedido pago não usa o Já estornei");
  await setStatus(late, "canceled");
  await as("authenticated", ADMIN_ID, () => db.query(`select public.mark_order_refunded($1)`, [late]));
  check((await orderOf(late)).refunded_at !== null, "Já estornei segue valendo para pedido cancelado com pagamento");
  check(await rejects(() => refund(late, 100, true), /refund_not_allowed/), "pedido cancelado não passa pelo Reembolsar");
}

async function creditRefundChecks() {
  console.log("\nreembolso como saldo");
  const toCredit = (code, cents, restock, note = null, user = ADMIN_ID) =>
    as("authenticated", user, () =>
      db.query(`select * from public.refund_order_to_credit($1, $2, $3, $4)`, [code, cents, restock, note]),
    ).then((result) => result.rows[0]);
  const orderOf = async (code) =>
    (await db.query(`select status, refunded_at, refund_amount_cents, refund_credit_code from public.orders where code = $1`, [code])).rows[0];
  const expensesOf = async (code) =>
    (await db.query(`select count(*)::int as total from public.expenses where description = $1`, [`Reembolso do pedido ${code}`])).rows[0].total;
  const couponOf = async (code) => (await db.query(`select kind, value, max_uses, active, notes from public.coupons where code = $1`, [code])).rows[0];

  const accountId = await newAccount("saldo-conta-errada");
  const code = await refundPaidOrder(accountId, 37000);
  check(await rejects(() => toCredit(code, 37000, true, null, STRANGER_ID), /forbidden/), "usuário sem permissão de pedidos não gera saldo");
  check(
    await rejects(() => as("anon", null, () => db.query(`select * from public.refund_order_to_credit($1, 100, true, null)`, [code])), /permission denied/),
    "visitante não gera saldo",
  );
  check(await rejects(() => toCredit(code, 99, true), /credit_too_low/), "saldo abaixo de R$ 1,00 é recusado");
  check(await rejects(() => toCredit(code, 37001, true), /invalid_amount/), "saldo acima do cobrado é recusado");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`select public.apply_order_refund($1, 100, true, null, null)`, [code])), /permission denied/),
    "a parte comum do reembolso não é chamada direto",
  );

  const result = await toCredit(code.toLowerCase(), 37000, true, "comprou a conta errada");
  check(result.restocked === true && /^SALDO-[0-9A-F]{6}$/.test(result.credit_code), "saldo devolve a conta para a vitrine e gera o código");
  const refunded = await orderOf(code);
  check(
    refunded.status === "paid" && refunded.refunded_at !== null && refunded.refund_amount_cents === 37000 && refunded.refund_credit_code === result.credit_code,
    "pedido segue pago, marcado como reembolsado com o código do saldo",
  );
  const coupon = await couponOf(result.credit_code);
  check(
    coupon?.kind === "fixed" && coupon.value === 37000 && coupon.max_uses === 1 && coupon.active && coupon.notes.includes(code),
    "o saldo vira cupom de valor fixo e uso único, com o pedido nas observações",
  );
  check((await expensesOf(code)) === 0, "saldo não entra como despesa: o dinheiro não saiu do caixa");
  check(await rejects(() => toCredit(code, 100, true), /refund_not_allowed/), "pedido não vira saldo duas vezes");

  const moneyAccount = await newAccount("saldo-em-dinheiro");
  const money = await refundPaidOrder(moneyAccount, 37000);
  await as("authenticated", ADMIN_ID, () => db.query(`select public.refund_order($1, 37000, true, null)`, [money]));
  check((await expensesOf(money)) === 1 && (await orderOf(money)).refund_credit_code === null, "reembolso em dinheiro continua lançando a despesa, sem código de saldo");
}

/** Ouvidoria: o visitante manda pelo site, só a equipe com Clientes lê, e o aviso vai só para o Jota. */
async function siteFeedbackChecks() {
  console.log("\nouvidoria");
  const submit = (kind, message, name = null, whatsapp = null, ip = "198.51.100.70") =>
    as("anon", null, () => db.query(`select public.submit_site_feedback($1, $2, $3, $4)`, [kind, message, name, whatsapp]), { ip });
  const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);

  await submit("idea", "  Podia ter filtro por nicho na vitrine.  ", "  Bia Souza ", "(84) 91234-5678");
  const saved = (await db.query(`select id, kind, message, name, whatsapp, status from public.site_feedback order by created_at desc limit 1`)).rows[0];
  check(
    saved?.kind === "idea" && saved.message === "Podia ter filtro por nicho na vitrine." && saved.name === "Bia Souza" && saved.whatsapp === "84912345678" && saved.status === "new",
    "visitante manda ideia; texto e nome sem espaços nas pontas, WhatsApp só com números, chega como nova",
  );
  await submit("praise", "Comprei e chegou rapidinho!", "", "");
  const anonymous = (await db.query(`select name, whatsapp from public.site_feedback where kind = 'praise'`)).rows[0];
  check(anonymous?.name === null && anonymous.whatsapp === null, "sem nome e sem WhatsApp a mensagem chega anônima");

  const notice = (await db.query(`select title, body, link, recipient_role from public.notifications where kind = 'feedback' order by created_at limit 1`)).rows[0];
  check(
    notice?.title === "Ouvidoria: ideia" && notice.body === "Podia ter filtro por nicho na vitrine." && notice.link === "/admin/ouvidoria" && notice.recipient_role === "admin",
    "o Jota recebe o aviso no sininho com o começo da mensagem",
  );
  const developerSees = await as("authenticated", DEVELOPER_ID, () => db.query(`select 1 from public.notifications where kind = 'feedback'`), { sessionId: DEVELOPER_SESSION });
  check(developerSees.rows.length === 0, "a desenvolvedora não recebe o aviso da ouvidoria");

  check(await rejects(() => submit("sugestao", "Uma mensagem qualquer aqui."), /check constraint|violates/), "assunto desconhecido é recusado");
  check(await rejects(() => submit("idea", "curta"), /check constraint|violates/), "mensagem curta demais é recusada");
  check(await rejects(() => submit("idea", "x".repeat(1001)), /check constraint|violates/), "mensagem longa demais é recusada");
  check(await rejects(() => submit("idea", "Mensagem com número errado.", null, "123"), /check constraint|violates/), "WhatsApp incompleto é recusado");
  check(
    await rejects(() => as("anon", null, () => db.query(`insert into public.site_feedback (kind, message) values ('idea', 'Direto na tabela, sem passar pela função.')`)), /permission denied/),
    "visitante não grava direto na tabela",
  );
  check(await rejects(() => as("anon", null, () => db.query(`select id from public.site_feedback`)), /permission denied/), "visitante não lê a ouvidoria");
  const strangerReads = await as("authenticated", STRANGER_ID, () => db.query(`select id from public.site_feedback`));
  check(strangerReads.rows.length === 0, "usuário que não é da equipe não lê a ouvidoria");

  const adminReads = await asAdmin(() => db.query(`select id from public.site_feedback`));
  check(adminReads.rows.length === 2, "o Jota lê as mensagens");
  await asAdmin(() => db.query(`update public.site_feedback set status = 'read' where id = $1`, [saved.id]));
  check((await db.query(`select status from public.site_feedback where id = $1`, [saved.id])).rows[0].status === "read", "o Jota marca como lida");
  check(
    await rejects(() => asAdmin(() => db.query(`update public.site_feedback set message = 'Outra coisa escrita pelo painel.' where id = $1`, [saved.id])), /permission denied/),
    "ninguém reescreve a mensagem do visitante",
  );
  check(await rejects(() => asAdmin(() => db.query(`update public.site_feedback set status = 'sumida' where id = $1`, [saved.id])), /check constraint|violates/), "situação desconhecida é recusada");

  const ticket = (
    await asAdmin(() =>
      db.query(`insert into public.support_tickets (title, description, area, priority) values ('Ouvidoria: filtro por nicho', 'Podia ter filtro por nicho na vitrine.', 'site', 'normal') returning id`),
    )
  ).rows[0].id;
  await asAdmin(() => db.query(`update public.site_feedback set ticket_id = $1 where id = $2`, [ticket, saved.id]));
  await db.query(`delete from public.support_tickets where id = $1`, [ticket]);
  const unlinked = (await db.query(`select id, ticket_id from public.site_feedback where id = $1`, [saved.id])).rows[0];
  check(unlinked?.id === saved.id && unlinked.ticket_id === null, "apagar o chamado da Layra não apaga a mensagem");

  for (let attempt = 0; attempt < 5; attempt += 1) await submit("idea", `Mensagem de teste número ${attempt}.`, null, null, "198.51.100.99");
  check(await rejects(() => submit("idea", "Sexta mensagem na mesma hora.", null, null, "198.51.100.99"), /too_many_attempts/), "no máximo 5 mensagens por hora do mesmo IP");
}
