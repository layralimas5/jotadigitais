import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AdminTagMessageRepository } from "@/application/ports";
import type { TagMessages } from "@/domain/tag-message";
import { fail } from "./supabase-repositories";

const rowSchema = z.object({ tag_key: z.string(), message: z.string() });

/** Tabela `account_tag_messages`: a página da conta lê; quem tem acesso a Contas grava. */
export class SupabaseTagMessageRepository implements AdminTagMessageRepository {
  constructor(private readonly client: SupabaseClient) {}

  async list(): Promise<TagMessages> {
    const { data, error } = await this.client.from("account_tag_messages").select("tag_key, message");
    if (error) fail(error);
    return Object.fromEntries(z.array(rowSchema).parse(data).map((row) => [row.tag_key, row.message]));
  }

  async set(key: string, message: string | null): Promise<void> {
    const { error } =
      message === null
        ? await this.client.from("account_tag_messages").delete().eq("tag_key", key)
        : await this.client.from("account_tag_messages").upsert({ tag_key: key, message }, { onConflict: "tag_key" });
    if (error) fail(error);
  }
}
