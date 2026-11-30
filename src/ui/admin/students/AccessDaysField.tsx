import { TextField } from "@/ui/components/form/Fields";
import { SegmentedField } from "../components/FormControls";

/** Prazo como o formulário guarda: vitalício ou um número de dias ainda em texto (o campo pode estar vazio). */
export interface AccessDaysValue {
  mode: "lifetime" | "days";
  days: string;
}

export const accessDaysValueOf = (days: number | null): AccessDaysValue => (days === null ? { mode: "lifetime", days: "365" } : { mode: "days", days: String(days) });

/** Número de dias para gravar (nulo = vitalício). Texto que não é número vai como NaN e a validação recusa. */
export const accessDaysOf = (value: AccessDaysValue): number | null => (value.mode === "lifetime" ? null : Number(value.days.trim() || Number.NaN));

interface AccessDaysFieldProps {
  legend: string;
  name: string;
  value: AccessDaysValue;
  onChange: (value: AccessDaysValue) => void;
  error?: string;
}

export function AccessDaysField({ legend, name, value, onChange, error }: AccessDaysFieldProps) {
  return (
    <div className="space-y-3">
      <SegmentedField
        legend={legend}
        name={name}
        value={value.mode}
        options={[
          { value: "lifetime", label: "Vitalício" },
          { value: "days", label: "Por dias" },
        ]}
        onChange={(mode) => onChange({ ...value, mode })}
      />
      {value.mode === "days" && (
        <TextField
          label="Quantos dias de acesso"
          name={`${name}-days`}
          type="number"
          inputMode="numeric"
          min={1}
          max={3650}
          value={value.days}
          onChange={(event) => onChange({ ...value, days: event.target.value })}
          hint="Conta a partir do dia em que o aluno é liberado. Ex.: 365 para um ano."
          error={error}
        />
      )}
    </div>
  );
}
