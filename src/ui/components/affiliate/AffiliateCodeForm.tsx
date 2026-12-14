import { useState, type FormEvent } from "react";
import { affiliateCodeSchema } from "@/application/affiliate-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import { AFFILIATE_CODE_RULE, affiliateLink, normalizeAffiliateCode } from "@/domain/affiliate";
import { affiliateWhatsAppLink } from "@/domain/affiliate-rewards";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";

interface AffiliateCodeFormProps {
  code: string;
  previousCodes: readonly string[];
  saving: boolean;
  /** Erro do servidor (ex.: código já usado). */
  error: string | null;
  /** Visualização pela equipe: mostra, mas não deixa salvar. */
  readOnly?: boolean;
  /** Recebe o código já conferido (minúsculo, 4 a 20 letras e números). */
  onSubmit: (code: string) => void;
}

/** "Código do link": troca o código e mostra como ficam os dois links. O código antigo continua valendo. */
export function AffiliateCodeForm({ code, previousCodes, saving, error, readOnly = false, onSubmit }: AffiliateCodeFormProps) {
  const [value, setValue] = useState(code);
  const [localError, setLocalError] = useState<string | null>(null);
  const origin = window.location.origin;
  const preview = value || code;
  const changed = value !== code;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = affiliateCodeSchema.safeParse({ code: value });
    if (!result.success) {
      setLocalError(fieldErrorsOf(result.error).code ?? AFFILIATE_CODE_RULE);
      return;
    }
    setLocalError(null);
    onSubmit(result.data.code);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
        <TextField
          label="Código do link"
          name="affiliateCode"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          className="[&_input]:font-mono"
          value={value}
          onChange={(event) => {
            setValue(normalizeAffiliateCode(event.target.value));
            setLocalError(null);
          }}
          hint={AFFILIATE_CODE_RULE}
          error={localError ?? error ?? undefined}
        />
        <Button type="submit" className="sm:mt-7" disabled={!changed || saving || readOnly}>
          {saving ? "Salvando…" : "Salvar código"}
        </Button>
      </div>
      <div className="rounded-xl border border-line bg-ink/50 px-3 py-2.5 text-xs text-mist" aria-live="polite">
        <p className="mb-1 font-medium text-fog">{changed ? "Como os links vão ficar" : "Links de agora"}</p>
        <p className="truncate font-mono">{affiliateLink(origin, preview)}</p>
        <p className="truncate font-mono">{affiliateWhatsAppLink(origin, preview)}</p>
      </div>
      <p className="text-xs text-mist">
        {previousCodes.length > 0
          ? `Os links com ${previousCodes.join(", ")} já mandados continuam valendo.`
          : "Ao trocar, os links que já foram mandados continuam valendo."}
      </p>
    </form>
  );
}
