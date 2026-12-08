import type { PreparedImage, PreparedVideo } from "@/application/ports";
import { SiteVideoError } from "@/domain/errors";
import { checkSiteVideo } from "@/domain/site-video";
import { preparePoster } from "./prepare-image";

/** Tempo para o navegador abrir o vídeo ou chegar ao quadro da capa. */
const STEP_TIMEOUT_MS = 15_000;
/** Quadro da capa: perto do começo, para a troca da capa pelo vídeo quase não aparecer, mas depois de um fade de abertura. */
const POSTER_AT_SECONDS = 1;
const UNREADABLE = "Não deu para abrir esse vídeo aqui. Exporte em MP4 (H.264) ou WebM e envie de novo.";

export interface VideoSelection extends PreparedVideo {
  /** Vídeo deitado: na tela em pé do site ele aparece cortado dos lados. Nulo quando não deu para medir. */
  landscape: boolean | null;
}

type StepOutcome = "done" | "failed" | "timed-out";

/** Dispara um passo do vídeo (abrir, buscar um quadro) e espera o evento dele, o erro ou o tempo acabar. */
function runStep(video: HTMLVideoElement, doneEvent: "loadedmetadata" | "seeked", start: () => void): Promise<StepOutcome> {
  return new Promise((resolve) => {
    const finish = (outcome: StepOutcome) => {
      window.clearTimeout(timer);
      video.removeEventListener(doneEvent, onDone);
      video.removeEventListener("error", onError);
      resolve(outcome);
    };
    const onDone = () => finish("done");
    const onError = () => finish("failed");
    const timer = window.setTimeout(() => finish("timed-out"), STEP_TIMEOUT_MS);
    video.addEventListener(doneEvent, onDone);
    video.addEventListener("error", onError);
    start();
  });
}

/**
 * Capa tirada de um quadro do vídeo. Vídeo que não decodifica é recusado; navegador que não entrega o quadro
 * (alguns iPhones antes de tocar) segue sem capa, e o Jota envia uma imagem.
 */
async function capturePoster(video: HTMLVideoElement): Promise<PreparedImage | null> {
  const at = Number.isFinite(video.duration) ? Math.min(POSTER_AT_SECONDS, video.duration / 3) : 0;
  const seek = await runStep(video, "seeked", () => {
    video.currentTime = Math.max(at, 0.001);
  });
  if (seek === "failed") throw new SiteVideoError(UNREADABLE);
  if (seek === "timed-out") return null;
  try {
    return await preparePoster(await createImageBitmap(video));
  } catch (error) {
    console.warn("Não deu para tirar a capa do vídeo", error);
    return null;
  }
}

/** Confere o arquivo, abre o vídeo no navegador (prova que ele toca) e tira a capa, tudo antes de enviar. */
export async function prepareVideo(file: File): Promise<VideoSelection> {
  const check = checkSiteVideo(file);
  if (!check.ok) throw new SiteVideoError(check.problem);

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const opened = await runStep(video, "loadedmetadata", () => {
      video.src = url;
    });
    if (opened === "failed" || (opened === "done" && video.videoWidth === 0)) throw new SiteVideoError(UNREADABLE);
    if (opened === "timed-out") return { file, poster: null, landscape: null };
    return { file, poster: await capturePoster(video), landscape: video.videoWidth > video.videoHeight };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
