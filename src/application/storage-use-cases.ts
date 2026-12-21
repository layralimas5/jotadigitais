import type { AdminRole } from "@/domain/admin-user";
import { StorageForbiddenError } from "@/domain/errors";
import type { DatabaseUsage, UnusedFile } from "@/domain/storage";
import type { AdminDeps } from "./admin-use-cases";

/** Resultado de um banco: o uso lido ou o motivo da falha, sem derrubar a leitura dos outros. */
export type StorageReading = { status: "ok"; usage: DatabaseUsage } | { status: "error"; name: string; message: string };

/** Aba Armazenamento é do admin e da desenvolvedora; o banco confere de novo. */
export const canSeeStorage = (role: AdminRole): boolean => role === "admin" || role === "developer";

/** Fotos sem uso da lixeira. Mesma regra da aba: só admin e desenvolvedora (o banco confere de novo). */
export function loadMediaTrash(deps: AdminDeps, role: AdminRole): Promise<UnusedFile[]> {
  if (!canSeeStorage(role)) throw new StorageForbiddenError();
  return deps.mediaTrash.listUnused();
}

/** Esvazia a lixeira: apaga de vez os arquivos listados. */
export async function emptyMediaTrash(deps: AdminDeps, role: AdminRole, files: readonly UnusedFile[]): Promise<void> {
  if (!canSeeStorage(role)) throw new StorageForbiddenError();
  if (files.length > 0) await deps.mediaTrash.remove(files.map((file) => file.name));
}

export async function loadStorageUsage(deps: AdminDeps, role: AdminRole): Promise<StorageReading[]> {
  if (!canSeeStorage(role)) throw new StorageForbiddenError();
  const results = await Promise.allSettled(deps.storage.map((reader) => reader.read()));
  return results.map((result, index): StorageReading =>
    result.status === "fulfilled"
      ? { status: "ok", usage: result.value }
      : {
          status: "error",
          name: deps.storage[index]?.name ?? "Banco",
          message: result.reason instanceof Error ? result.reason.message : "Não foi possível ler o uso.",
        },
  );
}
