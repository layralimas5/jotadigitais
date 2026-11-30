// Libera alunos da área do aluno: cria o login (ou aproveita o que já existe com o e-mail) e gera senha provisória.
// Roda no Supabase (Deno) com a chave de serviço, que nunca vai para o navegador. Quem chama precisa ser admin.
// Deploy: npx supabase functions deploy students
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.117.3";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DAY_MS = 86_400_000;

type ErrorCode = "forbidden" | "invalid" | "staff" | "not_found" | "server";

const STATUS: Record<ErrorCode, number> = { forbidden: 403, invalid: 400, staff: 409, not_found: 404, server: 500 };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
}

const failWith = (code: ErrorCode) => json({ error: code }, STATUS[code]);

/** Senha provisória fácil de digitar: sem 0/O, 1/l/I. Sempre com letra e número (regra das senhas do sistema). */
function temporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const random = crypto.getRandomValues(new Uint32Array(12));
  const chars = Array.from(random, (value) => all[value % all.length]);
  chars[0] = letters[random[0] % letters.length];
  chars[11] = digits[random[11] % digits.length];
  return chars.join("");
}

interface GrantInput {
  name: string;
  email: string;
  whatsapp: string | null;
  accessDays: number | null;
}

/** Mesmas regras do studentGrantSchema do painel. */
function parseGrant(body: Record<string, unknown>): GrantInput | null {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const whatsapp = typeof body.whatsapp === "string" ? body.whatsapp.replace(/\D/g, "") : "";
  const accessDays = body.accessDays === null || body.accessDays === undefined ? null : body.accessDays;
  if (name.length < 2 || name.length > 80) return null;
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return null;
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 15)) return null;
  if (accessDays !== null && (typeof accessDays !== "number" || !Number.isInteger(accessDays) || accessDays < 1 || accessDays > 3650)) return null;
  return { name, email, whatsapp: whatsapp || null, accessDays: accessDays as number | null };
}

/** E-mail da equipe da loja não vira aluno: o login dele entra no painel, e misturar os dois confunde. */
async function isStaff(service: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await service.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data !== null;
}

async function grant(service: SupabaseClient, input: GrantInput): Promise<Response> {
  const accessUntil = input.accessDays === null ? null : new Date(Date.now() + input.accessDays * DAY_MS).toISOString();
  const { data: existingId, error: lookupError } = await service.rpc("auth_user_id_by_email", { p_email: input.email });
  if (lookupError) throw lookupError;

  let userId = typeof existingId === "string" ? existingId : null;
  let password: string | null = null;
  if (userId) {
    if (await isStaff(service, userId)) return failWith("staff");
  } else {
    password = temporaryPassword();
    const { data, error } = await service.auth.admin.createUser({
      email: input.email,
      password,
      email_confirm: true,
      user_metadata: { name: input.name },
    });
    if (error) {
      console.error(error);
      return failWith("server");
    }
    userId = data.user.id;
  }

  // Liberar de novo quem já era aluno reativa e troca o prazo, mas mantém a data da primeira liberação
  // (as aulas que liberam "N dias depois" continuam contando de quando ele entrou).
  const { data: current, error: currentError } = await service.from("students").select("user_id").eq("user_id", userId).maybeSingle();
  if (currentError) throw currentError;
  const row = { name: input.name, email: input.email, whatsapp: input.whatsapp, status: "active", access_until: accessUntil };
  const { error: saveError } = current
    ? await service.from("students").update(row).eq("user_id", userId)
    : await service.from("students").insert({ ...row, user_id: userId, source: "manual" });
  if (saveError) {
    console.error(saveError);
    // Login criado agora e sem a linha de aluno: desfaz para não sobrar usuário solto.
    if (password) await service.auth.admin.deleteUser(userId);
    return failWith("server");
  }
  return json({ userId, email: input.email, password }, current ? 200 : 201);
}

async function resetPassword(service: SupabaseClient, userId: unknown): Promise<Response> {
  if (typeof userId !== "string" || userId.length === 0) return failWith("invalid");
  const { data: student, error } = await service.from("students").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!student) return failWith("not_found");
  if (await isStaff(service, userId)) return failWith("staff");
  const password = temporaryPassword();
  const { error: updateError } = await service.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    console.error(updateError);
    return failWith("server");
  }
  return json({ password });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (request.method !== "POST") return failWith("invalid");

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return failWith("server");

  const authorization = request.headers.get("Authorization") ?? "";
  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: auth } = await caller.auth.getUser();
  const { data: isAdmin } = await caller.rpc("is_admin");
  if (!auth.user || isAdmin !== true) return failWith("forbidden");

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return failWith("invalid");
  const payload = body as Record<string, unknown>;

  const service = createClient(url, serviceKey, { auth: { persistSession: false } });
  try {
    if (payload.action === "grant") {
      const input = parseGrant(payload);
      return input ? await grant(service, input) : failWith("invalid");
    }
    if (payload.action === "reset_password") return await resetPassword(service, payload.userId);
    return failWith("invalid");
  } catch (error) {
    console.error(error);
    return failWith("server");
  }
});
