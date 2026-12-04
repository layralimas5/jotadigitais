import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { ACCOUNT_DEVICES, ACCOUNT_DEVICE_LABEL, isAccountDevice, type AccountDevice } from "@/domain/account-device";
import { fillTemplate } from "@/domain/message-template";
import { SelectField } from "../components/FormControls";
import { useMessageTemplates } from "../hooks";
import { WHATSAPP_PATH } from "../navigation";

const DEVICE_OPTIONS = [{ value: "", label: "Não informar" }, ...ACCOUNT_DEVICES.map((value) => ({ value, label: ACCOUNT_DEVICE_LABEL[value] }))];

const TEMPLATES_PATH = `${WHATSAPP_PATH}?aba=mensagens`;

/** iPhone ou Android da conta, com a frase que vai na entrega (modelo "Aparelho na entrega") e o atalho para editá-la. */
export function AccountDeviceField({ value, onChange }: { value: AccountDevice | null; onChange: (device: AccountDevice | null) => void }) {
  const { device_line: deviceLine } = useMessageTemplates();
  const preview = value ? fillTemplate(deviceLine, { dispositivo: ACCOUNT_DEVICE_LABEL[value] }) : null;
  return (
    <div>
      <SelectField
        label="Aparelho da conta"
        name="device"
        value={value ?? ""}
        options={DEVICE_OPTIONS}
        onChange={(event) => onChange(isAccountDevice(event.target.value) ? event.target.value : null)}
        hint={preview ? `Vai na entrega: ${preview}` : "Marcado, vai sozinho na mensagem de entrega para quem comprar."}
      />
      <Link to={TEMPLATES_PATH} className="mt-1.5 inline-flex items-center gap-1 text-xs text-electric-soft underline-offset-4 hover:underline">
        <Pencil aria-hidden className="size-3" /> Editar a frase
      </Link>
    </div>
  );
}
