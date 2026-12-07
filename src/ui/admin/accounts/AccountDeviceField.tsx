import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { ACCOUNT_DEVICES, ACCOUNT_DEVICE_LABEL, isAccountDevice, resolveAccountDevice, type AccountDevice } from "@/domain/account-device";
import { fillTemplate } from "@/domain/message-template";
import { SelectField } from "../components/FormControls";
import { useDefaultAccountDevice, useMessageTemplates } from "../hooks";
import { WHATSAPP_PATH } from "../navigation";

const TEMPLATES_PATH = `${WHATSAPP_PATH}?aba=mensagens`;

const emptyOptionLabel = (fallback: AccountDevice | null) => (fallback ? `Usar o padrão (${ACCOUNT_DEVICE_LABEL[fallback]})` : "Não informar");

const optionsOf = (fallback: AccountDevice | null) => [
  { value: "", label: emptyOptionLabel(fallback) },
  ...ACCOUNT_DEVICES.map((value) => ({ value, label: ACCOUNT_DEVICE_LABEL[value] })),
];

/**
 * iPhone, Android ou PC da conta, com a frase que vai na entrega (modelo "Aparelho na entrega") e o atalho para editá-la.
 * Sem aparelho marcado, vale o padrão das contas (WhatsApp > Mensagens).
 */
export function AccountDeviceField({ value, onChange }: { value: AccountDevice | null; onChange: (device: AccountDevice | null) => void }) {
  const { device_line: deviceLine } = useMessageTemplates();
  const fallback = useDefaultAccountDevice();
  const device = resolveAccountDevice(value, fallback);
  const preview = device ? fillTemplate(deviceLine, { dispositivo: ACCOUNT_DEVICE_LABEL[device] }) : null;
  return (
    <div>
      <SelectField
        label="Aparelho da conta"
        name="device"
        value={value ?? ""}
        options={optionsOf(fallback)}
        onChange={(event) => onChange(isAccountDevice(event.target.value) ? event.target.value : null)}
        hint={preview ? `Vai na entrega: ${preview}` : "Marcado, vai sozinho na mensagem de entrega para quem comprar."}
      />
      <Link to={TEMPLATES_PATH} className="mt-1.5 inline-flex items-center gap-1 text-xs text-electric-soft underline-offset-4 hover:underline">
        <Pencil aria-hidden className="size-3" /> Editar a frase e o aparelho padrão
      </Link>
    </div>
  );
}
