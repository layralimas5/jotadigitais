import { PackagePlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { answerRestockPrompt } from "@/application/weekly-notice-use-cases";
import { RESTOCK_NOTE_MAX } from "@/domain/weekly-notices";
import { Button } from "@/ui/components/Button";
import type { AdminDeps } from "@/application/admin-use-cases";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import { FloatingCard } from "./FloatingCard";

const inputClass =
  "mt-1.5 h-10 w-full rounded-xl border border-line-strong bg-ink px-3 text-sm text-white [color-scheme:dark] transition-colors focus:border-electric focus:outline-none";

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-fog">
        {label}
      </label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />
    </div>
  );
}

/** `useMutation` devolve `undefined` quando falha: a gravação devolve `true` para dar para saber que deu certo. */
async function sendAnswer(deps: AdminDeps, raw: unknown): Promise<true> {
  await answerRestockPrompt(deps, raw);
  return true;
}

interface RestockPromptCardProps {
  /** Fecha por hoje: amanhã o card volta enquanto a semana não tiver resposta. */
  onLater: () => void;
  onAnswered: () => void;
}

/** Segunda a sexta, até responder: quando chega a próxima remessa e quando abre o carrinho dos alunos. */
export function RestockPromptCard({ onLater, onAnswered }: RestockPromptCardProps) {
  const [nextBatchOn, setNextBatchOn] = useState("");
  const [cartOpensOn, setCartOpensOn] = useState("");
  const [note, setNote] = useState("");
  const noteId = useId();
  const send = useMutation(sendAnswer);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!(await send.run({ nextBatchOn, cartOpensOn, note }))) return;
    toast.show("Enviado para a Layra. Obrigada!");
    onAnswered();
  };

  return (
    <FloatingCard icon={PackagePlus} title="Quando sai a próxima remessa?" onClose={onLater} closeLabel="Responder depois">
      <form onSubmit={(event) => void submit(event)} className="space-y-3">
        <p>Me conta quando chegam contas novas no sistema e quando você abre o carrinho para os alunos. Se ainda não souber, deixe em branco.</p>
        <div className="grid grid-cols-2 gap-2">
          <DateInput label="Remessa de contas" value={nextBatchOn} onChange={setNextBatchOn} />
          <DateInput label="Carrinho dos alunos" value={cartOpensOn} onChange={setCartOpensOn} />
        </div>
        <div>
          <label htmlFor={noteId} className="text-xs font-medium text-fog">
            Observação (opcional)
          </label>
          <textarea
            id={noteId}
            value={note}
            maxLength={RESTOCK_NOTE_MAX}
            rows={2}
            onChange={(event) => setNote(event.target.value)}
            className="mt-1.5 w-full resize-none rounded-xl border border-line-strong bg-ink px-3 py-2 text-sm text-white placeholder:text-mist/70 focus:border-electric focus:outline-none"
            placeholder="Ex.: a remessa ainda depende do fornecedor"
          />
        </div>
        {send.error && (
          <p role="alert" className="text-xs font-medium text-[#ff7a7a]">
            {send.error.message}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="h-9 flex-1" onClick={onLater}>
            Depois
          </Button>
          <Button type="submit" className="h-9 flex-1" disabled={send.pending}>
            {send.pending ? "Enviando…" : "Enviar"}
          </Button>
        </div>
      </form>
    </FloatingCard>
  );
}
