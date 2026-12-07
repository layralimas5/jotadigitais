import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

/** Conversa com menos que isso (em telas de altura) se rola na mão: os botões não aparecem. */
const LONG_PAGE_SCREENS = 1.8;
/** Distância (px) do começo da conversa ou do fim da página para o botão correspondente sumir. */
const EDGE_PX = 240;

interface JumpState {
  showUp: boolean;
  showDown: boolean;
}

const HIDDEN: JumpState = { showUp: false, showDown: false };

function jumpStateFor(topId: string): JumpState {
  const { scrollY, innerHeight } = window;
  const pageHeight = document.documentElement.scrollHeight;
  if (pageHeight < innerHeight * LONG_PAGE_SCREENS) return HIDDEN;
  const top = document.getElementById(topId);
  const topY = top ? top.getBoundingClientRect().top + scrollY : 0;
  return {
    showUp: scrollY > topY + EDGE_PX,
    showDown: scrollY + innerHeight < pageHeight - EDGE_PX,
  };
}

/** Acompanha a rolagem e o crescimento da página (respostas novas chegam sozinhas). */
function useJumpState(topId: string): JumpState {
  const [state, setState] = useState<JumpState>(HIDDEN);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = jumpStateFor(topId);
        setState((current) => (current.showUp === next.showUp && current.showDown === next.showDown ? current : next));
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [topId]);
  return state;
}

const behaviorOf = (reduceMotion: boolean): ScrollBehavior => (reduceMotion ? "auto" : "smooth");

function scrollToStart(id: string, reduceMotion: boolean) {
  document.getElementById(id)?.scrollIntoView({ behavior: behaviorOf(reduceMotion), block: "start" });
}

/** O fim é o fim da página: a última mensagem e o campo de resposta ficam à vista. */
function scrollToEnd(reduceMotion: boolean) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: behaviorOf(reduceMotion) });
}

interface ConversationJumpProps {
  /** Id do começo da conversa: a seta para cima leva até ele. */
  topId: string;
}

const BUTTON_CLASS =
  "grid size-11 place-items-center rounded-full border border-line-strong bg-surface/90 text-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.8)] backdrop-blur transition-colors hover:border-electric/60 hover:text-electric-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric";

/** Setas flutuantes para ir ao começo ou ao fim de uma conversa longa de chamado. */
export function ConversationJump({ topId }: ConversationJumpProps) {
  const { showUp, showDown } = useJumpState(topId);
  const reduceMotion = useReducedMotion() ?? false;
  const motionProps = reduceMotion
    ? {}
    : { initial: { opacity: 0, scale: 0.85 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.85 }, transition: { duration: 0.15 } };

  return (
    <nav
      aria-label="Rolar a conversa"
      className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-2 md:right-6 md:bottom-6"
    >
      <AnimatePresence initial={false}>
        {showUp && (
          <motion.button
            key="up"
            type="button"
            {...motionProps}
            onClick={() => scrollToStart(topId, reduceMotion)}
            aria-label="Ir para o começo da conversa"
            title="Ir para o começo da conversa"
            className={BUTTON_CLASS}
          >
            <ArrowUp aria-hidden className="size-5" />
          </motion.button>
        )}
        {showDown && (
          <motion.button
            key="down"
            type="button"
            {...motionProps}
            onClick={() => scrollToEnd(reduceMotion)}
            aria-label="Ir para o fim da conversa"
            title="Ir para o fim da conversa"
            className={BUTTON_CLASS}
          >
            <ArrowDown aria-hidden className="size-5" />
          </motion.button>
        )}
      </AnimatePresence>
    </nav>
  );
}
