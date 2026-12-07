import { useState } from "react";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { TextAreaField } from "../../components/FormControls";
import type { CatalogPage } from "./useStorefrontSettings";

interface ClosedNoticeEditorProps {
  page: CatalogPage;
  saving: boolean;
  onSave: (patch: Pick<CatalogPage, "closedTitle" | "closedMessage">) => void;
}

/** O aviso que o site mostra no lugar das contas: o Jota edita aqui mesmo, sem procurar na aba Site. */
export function ClosedNoticeEditor({ page, saving, onSave }: ClosedNoticeEditorProps) {
  const [title, setTitle] = useState(page.closedTitle);
  const [message, setMessage] = useState(page.closedMessage);
  const changed = title !== page.closedTitle || message !== page.closedMessage;
  const valid = title.trim().length > 0 && message.trim().length > 0;
  return (
    <details className="group rounded-xl border border-line-strong bg-ink px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-white">Editar o aviso de fora de estoque</summary>
      <div className="mt-3 space-y-3">
        <TextField label="Título" value={title} maxLength={90} onChange={(event) => setTitle(event.target.value)} />
        <TextAreaField label="Texto" value={message} maxLength={400} rows={4} onChange={(event) => setMessage(event.target.value)} />
        <Button
          type="button"
          className="w-full sm:w-auto"
          disabled={!changed || !valid || saving}
          onClick={() => onSave({ closedTitle: title.trim(), closedMessage: message.trim() })}
        >
          Salvar o aviso
        </Button>
      </div>
    </details>
  );
}
