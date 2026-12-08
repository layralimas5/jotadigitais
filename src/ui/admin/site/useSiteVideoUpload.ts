import { useCallback, useEffect, useRef, useState } from "react";
import { uploadSiteVideo } from "@/application/admin-use-cases";
import type { SiteVideo } from "@/domain/site-video";
import { useMutation } from "../hooks";
import { prepareVideo, type VideoSelection } from "../lib/prepare-video";

const NO_POSTER_NOTICE = "Não deu para tirar a capa deste vídeo aqui. Envie uma imagem em Enviar capa.";
const LANDSCAPE_NOTICE = "Esse vídeo está deitado: na tela em pé do site ele aparece cortado dos lados. Para aparecer inteiro, use vídeo em pé (9:16).";

/** Avisos sobre o vídeo que acabou de subir: não impedem, só explicam o que vai aparecer no site. */
function noticesOf(selection: VideoSelection, video: SiteVideo): string[] {
  return [!video.posterUrl && NO_POSTER_NOTICE, selection.landscape === true && LANDSCAPE_NOTICE].filter(
    (notice): notice is string => typeof notice === "string",
  );
}

/** Envia o vídeo do celular do topo com a capa tirada de um quadro e guarda os avisos sobre o arquivo enviado. */
export function useSiteVideoUpload(onUploaded: (video: SiteVideo) => void) {
  const [notices, setNotices] = useState<string[]>([]);
  // O envio leva segundos: ao terminar, vale o rascunho de agora, não o do momento em que o arquivo foi escolhido.
  const onUploadedRef = useRef(onUploaded);
  useEffect(() => {
    onUploadedRef.current = onUploaded;
  });
  const upload = useMutation(async (deps, file: File) => {
    const selection = await prepareVideo(file);
    const video = await uploadSiteVideo(deps, selection);
    return { video, notices: noticesOf(selection, video) };
  });
  const { run } = upload;

  const send = useCallback(
    async (file: File) => {
      setNotices([]);
      const result = await run(file);
      if (!result) return;
      setNotices(result.notices);
      onUploadedRef.current(result.video);
    },
    [run],
  );

  const clearNotices = useCallback(() => setNotices([]), []);

  return { send, pending: upload.pending, error: upload.error, notices, clearNotices };
}
