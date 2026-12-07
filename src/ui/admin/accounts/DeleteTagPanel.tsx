import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { deleteAccountTag } from "@/application/admin-use-cases";
import { cn } from "@/ui/lib/cn";
import { useMutation } from "../hooks";
import { useToast } from "../toast";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric";

export interface DeletableTag {
  label: string;
  /** Contas salvas que usam a tag. */
  accounts: number;
}

interface DeleteTagPanelProps {
  tags: readonly DeletableTag[];
  /** Depois de apagar: a ficha tira a tag da conta aberta e recarrega a lista. */
  onDeleted: (tag: string) => void;
}

const accountsText = (count: number) => (count === 1 ? "1 conta" : `${count} contas`);

/** Apaga uma tag criada de todas as contas de uma vez, com confirmação. Shop e Monetizada não entram (são fixas). */
export function DeleteTagPanel({ tags, onDeleted }: DeleteTagPanelProps) {
  const toast = useToast();
  const selectId = useId();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation(deleteAccountTag);

  const current = tags.find((tag) => tag.label === label) ?? tags[0];

  const close = () => {
    setOpen(false);
    setConfirming(false);
  };

  const confirm = async () => {
    if (!current) return;
    const changed = await remove.run(current.label);
    if (changed === undefined) return;
    toast.show(`Tag "${current.label}" apagada${changed ? ` de ${accountsText(changed)}` : ""}.`, "success");
    setConfirming(false);
    setLabel("");
    onDeleted(current.label);
  };

  if (tags.length === 0) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("mt-3 ml-4 inline-flex items-center gap-1.5 rounded-full text-xs font-medium text-fog hover:text-white", focusRing)}
      >
        <Trash2 aria-hidden className="size-3.5" /> Apagar uma tag
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-2xl border border-line-strong bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={selectId} className="text-xs font-medium text-fog">
            Tag para apagar
          </label>
          <select
            id={selectId}
            value={current?.label ?? ""}
            onChange={(event) => {
              setLabel(event.target.value);
              setConfirming(false);
            }}
            className="h-9 min-w-44 rounded-full border border-line-strong bg-ink px-3 text-sm text-white focus:border-electric focus:outline-none"
          >
            {tags.map((tag) => (
              <option key={tag.label} value={tag.label}>
                {tag.accounts ? `${tag.label} (${accountsText(tag.accounts)})` : tag.label}
              </option>
            ))}
          </select>
        </div>
        {!confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border border-[#ff7a7a]/50 px-4 text-sm font-medium text-[#ff7a7a] hover:bg-[#ff7a7a]/10", focusRing)}
          >
            <Trash2 aria-hidden className="size-4" /> Apagar
          </button>
        )}
        <button type="button" onClick={close} className={cn("ml-auto rounded text-xs text-mist hover:text-white", focusRing)}>
          Fechar
        </button>
      </div>

      {confirming && current && (
        <div role="alertdialog" aria-label={`Confirmar apagar a tag ${current.label}`} className="mt-4 rounded-xl border border-[#ff7a7a]/40 bg-[#ff7a7a]/[0.06] p-3">
          <p className="text-sm text-fog">
            Apagar a tag <strong className="text-white">{current.label}</strong>
            {current.accounts ? ` de ${accountsText(current.accounts)}` : ""}? Ela some da lista e de todas as contas, no painel e no site.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              disabled={remove.pending}
              onClick={() => void confirm()}
              className={cn("inline-flex h-9 items-center rounded-full bg-[#ff7a7a] px-4 text-sm font-semibold text-ink disabled:opacity-50", focusRing)}
            >
              {remove.pending ? "Apagando..." : "Sim, apagar"}
            </button>
            <button
              type="button"
              disabled={remove.pending}
              onClick={() => setConfirming(false)}
              className={cn("inline-flex h-9 items-center rounded-full border border-line-strong px-4 text-sm text-fog hover:text-white", focusRing)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      {remove.error && (
        <p role="alert" className="mt-3 text-xs font-medium text-[#ff7a7a]">
          Não foi possível apagar a tag. Tente de novo.
        </p>
      )}
    </div>
  );
}
