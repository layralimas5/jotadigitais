/**
 * Vídeo opcional na tela do celular do topo da página inicial. Um vídeo só vale para celular e computador:
 * toca sem som, em repetição, e fica melhor em pé (9:16).
 */

export interface SiteVideo {
  /** Link do vídeo; vazio quando não há vídeo. */
  url: string;
  /** Capa: aparece enquanto o vídeo carrega e para quem prefere menos movimento. Vazia quando não deu para tirar. */
  posterUrl: string;
}

export const NO_SITE_VIDEO: SiteVideo = { url: "", posterUrl: "" };

export const hasSiteVideo = (video: SiteVideo): boolean => video.url !== "";

/** Link aceito: o público do armazenamento (https) ou, no modo demonstração, o arquivo aberto nesta aba (blob:). */
export const isSiteVideoUrl = (url: string): boolean => url.length <= 500 && /^(https:\/\/|blob:)/.test(url);

export const SITE_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type SiteVideoType = (typeof SITE_VIDEO_TYPES)[number];

export const SITE_VIDEO_EXTENSION: Record<SiteVideoType, string> = { "video/mp4": "mp4", "video/webm": "webm" };

/** Mesmo limite do bucket site-videos. Um vídeo curto exportado em 720p fica bem abaixo disso. */
export const MAX_SITE_VIDEO_MB = 20;
export const MAX_SITE_VIDEO_BYTES = MAX_SITE_VIDEO_MB * 1024 * 1024;

export const SITE_VIDEO_TOO_BIG = `O vídeo passa de ${MAX_SITE_VIDEO_MB} MB. Envie um trecho mais curto ou exporte em 720p.`;
export const SITE_VIDEO_WRONG_TYPE = "Envie um vídeo em MP4 ou WebM.";
const MOV_NOT_SUPPORTED = "Vídeo .mov não toca em todos os celulares. Exporte em MP4 e envie de novo.";
const EMPTY_FILE = "Esse arquivo está vazio. Escolha o vídeo de novo.";

const isSiteVideoType = (type: string): type is SiteVideoType => (SITE_VIDEO_TYPES as readonly string[]).includes(type);

const TYPE_BY_EXTENSION: Record<string, SiteVideoType> = { mp4: "video/mp4", webm: "video/webm" };

/** Tipo do arquivo escolhido. Alguns sistemas não informam o tipo: aí vale a extensão do nome. */
function siteVideoTypeOf(file: { name: string; type: string }): SiteVideoType | null {
  const type = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (type) return isSiteVideoType(type) ? type : null;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return TYPE_BY_EXTENSION[extension] ?? null;
}

export type SiteVideoCheck = { ok: true; type: SiteVideoType } | { ok: false; problem: string };

/** Confere tipo e tamanho antes de enviar; o problema vem numa frase para o Jota. */
export function checkSiteVideo(file: { name: string; type: string; size: number }): SiteVideoCheck {
  const type = siteVideoTypeOf(file);
  if (!type) return { ok: false, problem: file.type === "video/quicktime" ? MOV_NOT_SUPPORTED : SITE_VIDEO_WRONG_TYPE };
  if (file.size === 0) return { ok: false, problem: EMPTY_FILE };
  if (file.size > MAX_SITE_VIDEO_BYTES) return { ok: false, problem: SITE_VIDEO_TOO_BIG };
  return { ok: true, type };
}
