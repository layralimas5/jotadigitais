import { useInView, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

/** Parte do vídeo que precisa estar na tela para ele baixar e tocar. */
const VISIBLE_SHARE = 0.5;

type Choice = "play" | "pause";

const onVisibilityChange = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};
const isPageVisible = () => document.visibilityState === "visible";

const onReadyStateChange = (notify: () => void) => {
  document.addEventListener("readystatechange", notify);
  return () => document.removeEventListener("readystatechange", notify);
};
const isPageLoaded = () => document.readyState === "complete";

/** Economia de dados ligada (Chrome no Android): o vídeo espera a pessoa pedir, como com animações reduzidas. */
const savesData = (): boolean => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Liga o arquivo só na hora de tocar: até lá o navegador baixa só a capa. Recusa do navegador vira "parado". */
function start(video: HTMLVideoElement, src: string, onRefused: () => void) {
  if (video.getAttribute("src") !== src) video.src = src;
  video.muted = true;
  video.play().catch((error: unknown) => {
    // Pausar antes de começar também rejeita (AbortError): isso não é recusa.
    if (error instanceof DOMException && error.name === "NotAllowedError") onRefused();
  });
}

export interface AmbientVideo {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Começa sozinho: falso para quem pede menos movimento ou economiza dados. */
  autoplay: boolean;
  /** Tocando (ou vai tocar quando aparecer) em vez de parado na capa. */
  playing: boolean;
  /** O arquivo não abriu: fica só a capa. */
  failed: boolean;
  toggle: () => void;
  onError: () => void;
}

/**
 * Vídeo decorativo, sem som e em repetição, que só baixa e toca quando aparece na tela, com a aba aberta e depois
 * de a página carregar (não disputa banda com o resto do topo). Sai da tela ou a aba fica oculta: pausa.
 * Quem pede menos movimento ou economiza dados vê a capa e toca se quiser; qualquer um pode pausar.
 */
export function useAmbientVideo(src: string): AmbientVideo {
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduceMotion = useReducedMotion() === true;
  const autoplay = !reduceMotion && !savesData();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [failed, setFailed] = useState(false);
  const inView = useInView(videoRef, { amount: VISIBLE_SHARE });
  const pageVisible = useSyncExternalStore(onVisibilityChange, isPageVisible);
  const pageLoaded = useSyncExternalStore(onReadyStateChange, isPageLoaded);
  const playing = choice === null ? autoplay : choice === "play";
  // Sozinho, só com a página carregada; quando a pessoa pede, na hora.
  const shouldPlay = playing && !failed && inView && pageVisible && (pageLoaded || choice === "play");

  const refuse = useCallback(() => setChoice("pause"), []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (shouldPlay) start(video, src, refuse);
    else video.pause();
  }, [shouldPlay, src, refuse]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      setChoice("pause");
      video.pause();
      return;
    }
    setChoice("play");
    // Ainda dentro do clique: o iPhone em modo de economia de bateria só deixa tocar assim.
    start(video, src, refuse);
  }, [playing, src, refuse]);

  const onError = useCallback(() => setFailed(true), []);

  return { videoRef, autoplay, playing, failed, toggle, onError };
}
