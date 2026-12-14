import { useEffect, useRef, useState } from "react";

/**
 * Diz se o texto do elemento passa do limite de linhas (line-clamp) e ficou cortado.
 * Mede de novo quando o tamanho muda (fonte carregando, tela girando). Enquanto `paused`, mantém a última medida:
 * com o texto aberto não há o que cortar, e o botão "ver menos" precisa continuar lá.
 */
export function useIsClamped<T extends HTMLElement>(paused = false) {
  const ref = useRef<T>(null);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || paused) return;
    const measure = () => setClamped(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [paused]);

  return { ref, clamped };
}
