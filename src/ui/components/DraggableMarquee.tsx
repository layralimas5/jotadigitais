import { useReducedMotion } from "framer-motion";
import { type ReactNode } from "react";
import { useDraggableMarquee } from "@/ui/hooks/useDraggableMarquee";
import { cn } from "@/ui/lib/cn";

interface DraggableMarqueeProps {
  /** Desenha uma cópia dos itens. Nas repetidas (`repeated`), botões e links ficam fora do Tab com tabIndex -1. */
  children: (repeated: boolean) => ReactNode;
  label: string;
  /** Segundos para os itens passarem uma vez. Maior = mais devagar. */
  durationSeconds?: number;
  /** Cópias em cada metade da faixa: uma metade precisa ser mais larga que a área visível. */
  repeat?: number;
  /** Espaço entre os itens de cada cópia (o mesmo vale como espaço entre uma cópia e a próxima). */
  gapClassName?: string;
  /** Segura a faixa parada (ex.: enquanto um elogio está aberto para leitura). */
  paused?: boolean;
  className?: string;
}

const EDGE_FADE = "[mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]";

/**
 * Faixa em loop contínuo para a esquerda que o cliente também pode arrastar até o item que quiser (filtros da
 * vitrine, elogios da home). Toda cópia aceita clique (é a que estiver na tela), mas só a primeira vale para teclado e
 * leitor de tela. Pausa no hover, no foco pelo teclado e logo depois de arrastar; com movimento reduzido vira rolagem
 * manual.
 */
export function DraggableMarquee({
  children,
  label,
  durationSeconds = 24,
  repeat = 3,
  gapClassName = "gap-2 pr-2",
  paused = false,
  className,
}: DraggableMarqueeProps) {
  const reduceMotion = useReducedMotion();
  const { viewportRef, trackRef, viewportProps } = useDraggableMarquee(durationSeconds * repeat, paused);

  if (reduceMotion) {
    return (
      <div role="group" aria-label={label} className={cn("flex overflow-x-auto [scrollbar-width:none]", gapClassName, className)}>
        {children(false)}
      </div>
    );
  }

  const copies = Array.from({ length: repeat * 2 }, (_, index) => index);
  return (
    <div
      ref={viewportRef}
      {...viewportProps}
      className={cn("cursor-grab touch-pan-y overflow-hidden py-0.5 select-none active:cursor-grabbing", EDGE_FADE, className)}
    >
      <div ref={trackRef} className="flex w-max will-change-transform">
        {copies.map((copy) =>
          copy === 0 ? (
            <div key={copy} role="group" aria-label={label} className={cn("flex shrink-0", gapClassName)}>
              {children(false)}
            </div>
          ) : (
            <div key={copy} aria-hidden className={cn("flex shrink-0", gapClassName)}>
              {children(true)}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
