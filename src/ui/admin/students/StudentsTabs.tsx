import { useSearchParams } from "react-router-dom";
import { cn } from "@/ui/lib/cn";

export const STUDENTS_TABS = [
  { id: "alunos", label: "Alunos" },
  { id: "conteudo", label: "Conteúdo" },
  { id: "mural", label: "Mural" },
  { id: "configuracoes", label: "Configurações" },
] as const;

export type StudentsTab = (typeof STUDENTS_TABS)[number]["id"];

const TAB_PARAM = "aba";
const DEFAULT_TAB: StudentsTab = "alunos";

const isStudentsTab = (value: string | null): value is StudentsTab => STUDENTS_TABS.some((tab) => tab.id === value);

/** Aba aberta fica no endereço (?aba=conteudo), para voltar direto nela. */
export function useStudentsTab(): [StudentsTab, (tab: StudentsTab) => void] {
  const [params, setParams] = useSearchParams();
  const requested = params.get(TAB_PARAM);
  const tab = isStudentsTab(requested) ? requested : DEFAULT_TAB;
  const setTab = (next: StudentsTab) => {
    const nextParams = new URLSearchParams(params);
    if (next === DEFAULT_TAB) nextParams.delete(TAB_PARAM);
    else nextParams.set(TAB_PARAM, next);
    setParams(nextParams, { replace: true });
  };
  return [tab, setTab];
}

export function StudentsTabBar({ tab, onChange }: { tab: StudentsTab; onChange: (tab: StudentsTab) => void }) {
  return (
    <div role="tablist" aria-label="Área do aluno" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {STUDENTS_TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          onClick={() => onChange(item.id)}
          className={cn(
            "shrink-0 rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric",
            tab === item.id ? "border-electric bg-electric/15 text-white" : "border-line-strong text-mist hover:text-white",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
