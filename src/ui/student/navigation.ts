import { House, Settings, type LucideIcon } from "lucide-react";

/**
 * Menu da área do aluno, no mesmo formato do painel da loja e do afiliado: grupos no menu lateral e os mesmos itens
 * na barra de baixo do celular (são poucos, então não precisa do "Mais").
 */

/** Trecho do endereço depois da base da área do aluno ("" é o início). */
export type StudentPage = "" | "configuracoes";

export interface StudentNavItem {
  page: StudentPage;
  label: string;
  icon: LucideIcon;
}

export interface StudentNavGroup {
  label: string | null;
  items: readonly StudentNavItem[];
}

const HOME: StudentNavItem = { page: "", label: "Início", icon: House };
const SETTINGS: StudentNavItem = { page: "configuracoes", label: "Configurações", icon: Settings };

export const STUDENT_NAV_GROUPS: readonly StudentNavGroup[] = [
  { label: null, items: [HOME] },
  { label: "Conta", items: [SETTINGS] },
];

export const STUDENT_BOTTOM_NAV: readonly StudentNavItem[] = [HOME, SETTINGS];

/** "Conta › Configurações" para o topo, a partir do primeiro trecho do endereço. */
export function studentCrumbOf(segment: string): { section: string; page: string } {
  if (segment === "aula") return { section: "Curso", page: "Aula" };
  for (const group of STUDENT_NAV_GROUPS) {
    const item = group.items.find((entry) => entry.page === segment);
    if (item) return { section: group.label ?? "Área do aluno", page: item.label };
  }
  return { section: "Área do aluno", page: "Início" };
}
