import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { container } from "@/app/container";
import { checkAccountRelease } from "@/application/use-cases";
import { RELEASE_PARAM } from "@/domain/account-release";
import { forgetReleaseCode, storeReleaseCode, storedReleaseCode } from "@/ui/lib/released-accounts";
import { useAsync } from "./useAsync";

export type AccountRelease = "checking" | "released" | "none";

/**
 * A conta foi liberada para esta pessoa por link exclusivo? Usa o código do endereço ou o guardado neste aparelho e
 * confere no banco. Código que não vale mais (link trocado ou conta vendida) é esquecido.
 */
export function useAccountRelease(slug: string | null): AccountRelease {
  const [params] = useSearchParams();
  const code = slug ? (params.get(RELEASE_PARAM) ?? storedReleaseCode(slug)) : null;
  const check = useAsync(
    () => (slug && code ? checkAccountRelease(container.store, slug, code) : Promise.resolve(false)),
    `release:${slug ?? ""}:${code ?? ""}`,
  );
  const valid = check.status === "success" && check.data;

  const checked = check.status === "success";
  useEffect(() => {
    if (!slug || !code || !checked) return;
    if (valid) storeReleaseCode(slug, code);
    else forgetReleaseCode(slug);
  }, [slug, code, checked, valid]);

  if (!code) return "none";
  if (check.status === "loading") return "checking";
  return valid ? "released" : "none";
}
