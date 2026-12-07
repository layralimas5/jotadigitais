import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AccountReleaseChecker, AdminAccountReleaseRepository } from "@/application/ports";
import { fail } from "./supabase-repositories";

const codeRowSchema = z.object({ code: z.string() });

/** Site: pergunta ao banco se o código do link vale para a conta, sem nunca ler os códigos. */
export class SupabaseAccountReleaseChecker implements AccountReleaseChecker {
  constructor(private readonly client: SupabaseClient) {}

  async isValid(slug: string, code: string): Promise<boolean> {
    const { data, error } = await this.client.rpc("account_release_valid", { p_slug: slug, p_code: code });
    if (error) fail(error);
    return data === true;
  }
}

/** Painel: um link por conta. Gerar de novo apaga o anterior e o banco cria um código novo. */
export class SupabaseAccountReleaseRepository implements AdminAccountReleaseRepository {
  constructor(private readonly client: SupabaseClient) {}

  async find(accountId: string): Promise<string | null> {
    const { data, error } = await this.client.from("account_release_links").select("code").eq("account_id", accountId).maybeSingle();
    if (error) fail(error);
    return data ? codeRowSchema.parse(data).code : null;
  }

  async renew(accountId: string): Promise<string> {
    await this.revoke(accountId);
    const { data, error } = await this.client.from("account_release_links").insert({ account_id: accountId }).select("code").single();
    if (error) fail(error);
    return codeRowSchema.parse(data).code;
  }

  async revoke(accountId: string): Promise<void> {
    const { error } = await this.client.from("account_release_links").delete().eq("account_id", accountId);
    if (error) fail(error);
  }
}
