import { useState } from "react";
import { getDefaultAccountDevice, saveDefaultAccountDevice } from "@/application/admin-use-cases";
import { ACCOUNT_DEVICES, ACCOUNT_DEVICE_LABEL, isAccountDevice, type AccountDevice } from "@/domain/account-device";
import { InlineError } from "../components/AdminUi";
import { SelectField } from "../components/FormControls";
import { useAdminQuery, useMutation } from "../hooks";
import { useToast } from "../toast";

const OPTIONS = [{ value: "", label: "Sem padrão" }, ...ACCOUNT_DEVICES.map((value) => ({ value, label: ACCOUNT_DEVICE_LABEL[value] }))];

function DefaultDeviceSelect({ initial }: { initial: AccountDevice | null }) {
  const toast = useToast();
  const [value, setValue] = useState(initial);
  const save = useMutation(saveDefaultAccountDevice);

  const onChange = async (next: AccountDevice | null) => {
    const previous = value;
    setValue(next);
    const saved = await save.run(next);
    if (saved === undefined) {
      setValue(previous);
      toast.show("Não foi possível salvar o aparelho padrão.", "error");
      return;
    }
    toast.show(saved ? `Contas sem aparelho marcado agora vão como ${ACCOUNT_DEVICE_LABEL[saved]}.` : "Aparelho padrão removido.");
  };

  return (
    <div aria-busy={save.pending}>
      <SelectField
        label="Aparelho padrão das contas"
        name="defaultDevice"
        value={value ?? ""}
        options={OPTIONS}
        disabled={save.pending}
        onChange={(event) => void onChange(isAccountDevice(event.target.value) ? event.target.value : null)}
        hint="Vai na mensagem de entrega quando a ficha da conta não tem aparelho marcado. O marcado na ficha sempre vale primeiro."
        className="max-w-sm"
      />
      {save.error && <InlineError message={save.error.message} />}
    </div>
  );
}

/** WhatsApp > Mensagens: aparelho usado na linha "Aparelho na entrega" para contas sem aparelho marcado. */
export function DefaultDeviceSetting() {
  const saved = useAdminQuery(getDefaultAccountDevice, "default-account-device");
  if (saved.status === "loading") return null;
  if (saved.status === "error") return <InlineError message="Não deu para carregar o aparelho padrão." />;
  return (
    <section aria-label="Aparelho padrão das contas" className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
      <DefaultDeviceSelect initial={saved.data} />
    </section>
  );
}
