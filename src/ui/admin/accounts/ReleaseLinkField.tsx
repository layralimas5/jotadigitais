import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { findAccountReleaseCode, renewAccountReleaseCode, revokeAccountReleaseCode } from "@/application/admin-use-cases";
import { useAdminQuery, useMutation } from "../hooks";

interface ReleaseLinkFieldProps {
  accountId: string;
  /** Código que vai no link da mensagem; nulo manda o link comum da conta. */
  onCodeChange: (code: string | null) => void;
}

/**
 * "Link exclusivo" na oferta da conta: abre só esta conta para quem receber, mesmo com a vitrine fechada ou o tipo
 * fora do site. Gerar de novo troca o código (o link antigo para de funcionar); desativar apaga.
 */
export function ReleaseLinkField({ accountId, onCodeChange }: ReleaseLinkFieldProps) {
  const saved = useAdminQuery((deps) => findAccountReleaseCode(deps, accountId), `release-link:${accountId}`);
  const [code, setCode] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const renew = useMutation(renewAccountReleaseCode);
  const revoke = useMutation(revokeAccountReleaseCode);
  const pending = renew.pending || revoke.pending;
  const loadedCode = saved.status === "success" ? saved.data : null;
  const current = code ?? loadedCode;

  useEffect(() => {
    onCodeChange(enabled ? current : null);
  }, [enabled, current, onCodeChange]);

  const generate = async () => {
    const created = await renew.run(accountId);
    if (created !== undefined) setCode(created);
  };

  const toggle = async (checked: boolean) => {
    setEnabled(checked);
    if (checked && !current) await generate();
  };

  const disable = async () => {
    const done = await revoke.run(accountId);
    if (done === undefined) return;
    setCode(null);
    setEnabled(false);
    saved.reload();
  };

  const error = renew.error ?? revoke.error;

  return (
    <div className="rounded-xl border border-line-strong px-4 py-3">
      <label className="flex cursor-pointer items-start gap-3 text-sm text-fog">
        <input
          type="checkbox"
          name="releaseLink"
          checked={enabled}
          disabled={pending || saved.status === "loading"}
          onChange={(event) => void toggle(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-electric"
        />
        <span>
          <span className="inline-flex items-center gap-1.5 font-medium text-white">
            <KeyRound aria-hidden className="size-4" /> Mandar com link exclusivo
          </span>
          <span className="block text-xs text-mist">
            Abre só esta conta para quem receber, mesmo com a vitrine fechada. Quando ela for vendida, o link para de funcionar.
          </span>
        </span>
      </label>
      {enabled && current && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-8 text-xs">
          <button type="button" disabled={pending} onClick={() => void generate()} className="text-electric-soft underline-offset-4 hover:underline disabled:opacity-50">
            Gerar link novo (o anterior para de funcionar)
          </button>
          <button type="button" disabled={pending} onClick={() => void disable()} className="text-mist underline-offset-4 hover:text-white hover:underline disabled:opacity-50">
            Desativar link
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 pl-8 text-xs font-medium text-[#ff7a7a]">
          Não foi possível atualizar o link exclusivo. Tente de novo.
        </p>
      )}
    </div>
  );
}
