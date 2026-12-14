import { ArrowLeft, ExternalLink, Eye, GraduationCap, LogOut, MessageCircle, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import type { StudentMe } from "@/domain/course";
import { Logo, LogoMark } from "@/ui/components/Logo";
import { PanelBottomNav, PanelCrumb, PanelSidebar, type PanelNavGroup } from "@/ui/components/panel-shell/PanelShell";
import { PanelUserMenu, type PanelMenuItem } from "@/ui/components/panel-shell/PanelUserMenu";
import { useSidebarCollapsed } from "@/ui/components/panel-shell/useSidebarCollapsed";
import { useMediaQuery } from "@/ui/hooks/useMediaQuery";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { cn } from "@/ui/lib/cn";
import { formatDay } from "../format";
import { useCourseSettings } from "../hooks";
import { STUDENT_BOTTOM_NAV, STUDENT_NAV_GROUPS, studentCrumbOf, type StudentPage } from "../navigation";
import { useStudentPaths, useStudentSession } from "../session";

/** A escolha de menu encolhido do aluno fica separada da dos outros painéis (pode ser o mesmo navegador). */
const SIDEBAR_KEY = "jota:student-sidebar-collapsed";

/** Mesmo ponto do `md:` do Tailwind, onde o menu lateral aparece. */
const DESKTOP_QUERY = "(min-width: 48rem)";

const NAV_LABEL = "Área do aluno";

/** Faixa da visualização pela desenvolvedora: de quem é a área, que nada é salvo e o caminho de volta. */
export function PreviewBar({ name, backPath }: { name: string | null; backPath: string }) {
  return (
    <div role="status" className="bg-violet text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm sm:px-6 md:px-8">
        <span className="flex min-w-0 items-center gap-2">
          <Eye aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0">
            Vendo como <strong>{name ?? "aluno"}</strong> — só leitura, dados pessoais mascarados.
          </span>
        </span>
        <Link
          to={backPath}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-medium hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft aria-hidden className="size-4" /> Voltar aos alunos
        </Link>
      </div>
    </div>
  );
}

/** Logo e o nome do curso, como o "Afiliado" do painel do afiliado. */
function StudentBrand({ stacked = false }: { stacked?: boolean }) {
  const settings = useCourseSettings();
  const paths = useStudentPaths();
  return (
    <Link
      to={paths.home}
      aria-label={`${settings.title}, início`}
      className={cn("flex min-w-0 rounded-md", stacked ? "flex-col items-center gap-2" : "items-center gap-2.5")}
    >
      <Logo />
      <span
        className={cn(
          "flex min-w-0 items-center gap-1.5 font-display text-[0.68rem] font-semibold tracking-[0.12em] text-mist uppercase",
          !stacked && "max-[360px]:hidden",
        )}
      >
        <GraduationCap aria-hidden className="size-3.5 shrink-0 text-electric" />
        <span className="truncate">{settings.title}</span>
      </span>
    </Link>
  );
}

const footerLinkClass = "flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-mist transition-colors hover:bg-white/[0.06] hover:text-white";

function FooterLink({ href, icon, label, iconOnly }: { href: string; icon: ReactNode; label: string; iconOnly: boolean }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={iconOnly ? label : undefined} className={cn(footerLinkClass, iconOnly && "justify-center px-0")}>
      {icon} <span className={iconOnly ? "sr-only" : undefined}>{label}</span>
      <span className="sr-only">(abre em outra aba)</span>
    </a>
  );
}

/** Rodapé do menu lateral: falar com a loja (se houver WhatsApp salvo) e ver a loja. */
function SidebarFooter({ iconOnly }: { iconOnly: boolean }) {
  const { whatsappUrl } = useStoreSettings();
  return (
    <>
      {whatsappUrl && <FooterLink href={whatsappUrl} icon={<MessageCircle aria-hidden className="size-4" />} label="Falar com a loja" iconOnly={iconOnly} />}
      <FooterLink href="/" icon={<ExternalLink aria-hidden className="size-4" />} label="Ver a loja" iconOnly={iconOnly} />
    </>
  );
}

/** Menu da conta: configurações e sair. Na visualização, sair vira a volta para a lista de alunos. */
function StudentUserMenu({ me }: { me: StudentMe }) {
  const { signOut, preview } = useStudentSession();
  const paths = useStudentPaths();
  const items: PanelMenuItem[] = [
    { key: "settings", label: "Configurações", icon: Settings, to: paths.settings },
    preview
      ? { key: "back", label: "Voltar aos alunos", icon: ArrowLeft, to: preview.backPath }
      : { key: "sign-out", label: "Sair", icon: LogOut, danger: true, onSelect: () => void signOut() },
  ];
  const access = me.accessUntil ? `Acesso até ${formatDay(me.accessUntil)}` : "Acesso vitalício";
  return <PanelUserMenu name={me.name} email={me.email} badge={<span className="mt-1.5 block truncate text-mist">{access}</span>} items={items} />;
}

/** Topo: no computador, onde você está à esquerda e a conta à direita; no celular, a marca no lugar. */
function StudentTopBar({ me }: { me: StudentMe }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const { basePath } = useStudentSession();
  const { pathname } = useLocation();
  const segment = pathname.slice(basePath.length).replace(/^\//, "").split("/")[0] ?? "";
  const crumb = studentCrumbOf(segment);
  return (
    <header className={cn("sticky top-0 z-30 border-b border-line backdrop-blur-xl", desktop ? "bg-ink/85" : "bg-black/85")}>
      <div className={cn("flex items-center justify-between gap-4", desktop ? "h-16 px-8" : "h-14 px-4")}>
        {desktop ? <PanelCrumb section={crumb.section} page={crumb.page} /> : <StudentBrand />}
        <div className="flex shrink-0 items-center">
          <StudentUserMenu me={me} />
        </div>
      </div>
    </header>
  );
}

/**
 * Casca do aluno logado, a mesma do painel da loja e do afiliado: menu lateral em grupos (encolhe para os ícones),
 * topo com onde você está e a conta, e no celular a barra de baixo.
 */
export function StudentShell({ me, children }: { me: StudentMe; children: ReactNode }) {
  const { preview } = useStudentSession();
  const paths = useStudentPaths();
  const sidebar = useSidebarCollapsed(false, SIDEBAR_KEY);
  const pathOf = (page: StudentPage) => (page === "" ? paths.home : `${paths.home}/${page}`);

  const groups: PanelNavGroup[] = STUDENT_NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.map((item) => ({ to: pathOf(item.page), label: item.label, icon: item.icon, end: item.page === "" })),
  }));
  const bottom = STUDENT_BOTTOM_NAV.map((item) => ({ to: pathOf(item.page), label: item.label, icon: item.icon, end: item.page === "" }));

  return (
    <div className="min-h-screen bg-ink">
      <PanelSidebar
        navLabel={NAV_LABEL}
        layoutId="student-sidebar-active"
        collapsed={sidebar.collapsed}
        onToggle={sidebar.toggle}
        groups={groups}
        brand={<StudentBrand stacked />}
        collapsedBrand={
          <Link to={paths.home} aria-label="Área do aluno, início" className="rounded-md">
            <LogoMark />
          </Link>
        }
        footer={(iconOnly) => <SidebarFooter iconOnly={iconOnly} />}
      />
      <div className="transition-[padding] duration-300 ease-out motion-reduce:transition-none md:pl-[var(--sidebar-w,15rem)]">
        {preview && <PreviewBar name={me.name} backPath={preview.backPath} />}
        <StudentTopBar me={me} />
        <main id="conteudo" className="mx-auto max-w-5xl px-4 pt-5 pb-32 sm:px-6 md:px-8 md:pt-8 md:pb-16">
          {children}
        </main>
      </div>
      <PanelBottomNav navLabel={NAV_LABEL} layoutId="student-bottom-active" entries={bottom} />
    </div>
  );
}
