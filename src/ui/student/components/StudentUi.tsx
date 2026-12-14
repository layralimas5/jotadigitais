import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/ui/components/Logo";
import { cn } from "@/ui/lib/cn";

export function StudentSpinner({ label = "Carregando" }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-[40vh] place-items-center">
      <span className="flex items-center gap-3 text-sm text-mist">
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-electric border-t-transparent motion-reduce:animate-none" />
        {label}
      </span>
    </div>
  );
}

/** Tela de aviso no centro (acesso bloqueado, vencido, login que não é de aluno). */
export function CenteredCard({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <main id="conteudo" className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-center sm:p-8">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        {icon && <div className="mt-6 flex justify-center">{icon}</div>}
        <h1 className="mt-4 font-display text-xl font-semibold text-white">{title}</h1>
        <div className="mt-3 space-y-5 text-sm text-fog">{children}</div>
      </div>
    </main>
  );
}

/** Página pública da área do aluno (login, nova senha, aulas grátis): logo em cima e o brilho do site. */
export function StudentPublicShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main id="conteudo" className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-electric/20 blur-[120px]" />
      <div className={cn("relative w-full", wide ? "max-w-3xl" : "max-w-sm")}>
        <div className="flex justify-center">
          <a href="/" aria-label="Ir para a loja" className="rounded-md">
            <Logo size="md" />
          </a>
        </div>
        {children}
      </div>
    </main>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-[#ffb4b4]">
      {children}
    </p>
  );
}

/** Barra de progresso com o número ao lado (o leitor de tela lê "x de y aulas"). */
export function ProgressBar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-electric to-[#7cc4ff] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-10 text-right text-xs font-semibold text-white tabular-nums">{percent}%</span>
    </div>
  );
}

export function NewBadge() {
  return <span className="rounded-full bg-electric/15 px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-electric uppercase">Nova</span>;
}

/** Aviso no lugar de uma ação do aluno quando a desenvolvedora está vendo como ele (nada é gravado). */
export function PreviewHint({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl border border-violet/40 bg-violet/10 px-4 py-3 text-sm text-fog">
      <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-white" />
      <span>{children}</span>
    </p>
  );
}
