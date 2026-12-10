import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { MAX_BACKUP_CODE_LENGTH } from "@/domain/delivery-login";
import { formatBackupCodes, fillTemplate } from "@/domain/message-template";
import { TextField } from "@/ui/components/form/Fields";
import { useMessageTemplates } from "../hooks";
import { WHATSAPP_PATH } from "../navigation";

const TEMPLATES_PATH = `${WHATSAPP_PATH}?aba=mensagens`;
const SAMPLE_CODES = ["1234 5678", "8765 4321"];

interface BackupCodesFieldsProps {
  codes: readonly string[];
  error?: string;
  onChange: (codes: string[]) => void;
}

/** Códigos reserva do Instagram, com a explicação que vai na entrega (modelo "Códigos reserva") e o atalho para editá-la. */
export function BackupCodesFields({ codes, error, onChange }: BackupCodesFieldsProps) {
  const { backup_codes_line: line } = useMessageTemplates();
  const filled = codes.map((code) => code.trim()).filter(Boolean);
  const preview = fillTemplate(line, { codigos_reserva: formatBackupCodes(filled.length > 0 ? filled : SAMPLE_CODES) });
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {codes.map((code, index) => (
          <TextField
            key={index}
            label={`Código reserva ${index + 1}`}
            name={index === 0 ? "access.backupCodes" : `access.backupCodes.${index}`}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={MAX_BACKUP_CODE_LENGTH}
            placeholder={SAMPLE_CODES[index]}
            value={code}
            onChange={(event) => onChange(codes.map((current, at) => (at === index ? event.target.value : current)))}
            error={index === 0 ? error : undefined}
          />
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-mist">
        {filled.length > 0 ? "Vai na entrega:" : "Preenchido, vai na entrega assim:"} {preview}
      </p>
      <Link to={TEMPLATES_PATH} className="mt-1.5 inline-flex items-center gap-1 text-xs text-electric-soft underline-offset-4 hover:underline">
        <Pencil aria-hidden className="size-3" /> Editar a explicação
      </Link>
    </div>
  );
}
