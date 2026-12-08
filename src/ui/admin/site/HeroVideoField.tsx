import { Film, ImagePlus, Trash2 } from "lucide-react";
import { hasSiteVideo, MAX_SITE_VIDEO_MB, NO_SITE_VIDEO, SITE_VIDEO_TYPES, type SiteVideo } from "@/domain/site-video";
import { cn } from "@/ui/lib/cn";
import { DropZone, FileDropZone } from "../components/ImageUpload";
import { preparePosterFile } from "../lib/prepare-image";
import { useSiteVideoUpload } from "./useSiteVideoUpload";

/** Caminho do campo: o clique no celular da prévia traz o foco para cá. */
const FIELD_NAME = "hero.phoneVideo";
const VIDEO_ACCEPT = SITE_VIDEO_TYPES.join(",");

const HINT_WITHOUT_VIDEO = `Opcional. Sem vídeo, o celular mostra o perfil abaixo e só aparece no computador. Com vídeo, ele aparece também para quem entra pelo celular. Use vídeo em pé (9:16), MP4 ou WebM, até ${MAX_SITE_VIDEO_MB} MB.`;
const HINT_WITH_VIDEO =
  "Um vídeo só para celular e computador. Toca sem som e repetindo; a capa aparece enquanto ele carrega e para quem usa o aparelho com animações reduzidas. No celular, os selos ficam de fora para não cobrir o vídeo.";

function PosterThumb({ posterUrl }: { posterUrl: string }) {
  const frame = "aspect-[9/16] w-24 shrink-0 rounded-xl border";
  if (!posterUrl) {
    return (
      <span className={cn(frame, "grid place-items-center border-dashed border-line-strong text-mist")}>
        <Film aria-hidden className="size-5" />
      </span>
    );
  }
  return <img src={posterUrl} alt="Capa do vídeo" className={cn(frame, "border-line bg-ink object-cover")} />;
}

interface HeroVideoFieldProps {
  video: SiteVideo;
  onChange: (video: SiteVideo) => void;
}

/** Vídeo opcional na tela do celular do topo: enviar, trocar, trocar a capa e remover. */
export function HeroVideoField({ video, onChange }: HeroVideoFieldProps) {
  const upload = useSiteVideoUpload(onChange);
  const withVideo = hasSiteVideo(video);

  const remove = () => {
    upload.clearNotices();
    onChange(NO_SITE_VIDEO);
  };

  return (
    <div>
      <p className="text-sm font-medium text-fog">Vídeo na tela do celular</p>
      <div className="mt-2 flex items-start gap-3">
        {withVideo && <PosterThumb posterUrl={video.posterUrl} />}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <FileDropZone
            accept={VIDEO_ACCEPT}
            name={FIELD_NAME}
            label={withVideo ? "Trocar vídeo" : "Enviar vídeo"}
            pending={upload.pending}
            pendingLabel="Enviando vídeo…"
            error={upload.error}
            onFile={(file) => void upload.send(file)}
            className={withVideo ? "h-14" : "h-36"}
          >
            <span className="flex flex-col items-center gap-1 px-4 text-sm text-mist">
              {!withVideo && <Film aria-hidden className="mb-0.5 size-5 text-electric" />}
              <span className="font-medium text-white">{withVideo ? "Trocar vídeo" : "Enviar vídeo"}</span>
              {!withVideo && <span className="text-xs">Clique ou arraste. MP4 ou WebM, até {MAX_SITE_VIDEO_MB} MB.</span>}
            </span>
          </FileDropZone>
          {withVideo && (
            <>
              <DropZone
                folder="site"
                prepare={preparePosterFile}
                label={video.posterUrl ? "Trocar capa do vídeo" : "Enviar capa do vídeo"}
                onUploaded={(image) => {
                  upload.clearNotices();
                  onChange({ ...video, posterUrl: image.url });
                }}
                className="h-14"
              >
                <span className="flex items-center gap-2 px-4 text-sm font-medium text-white">
                  <ImagePlus aria-hidden className="size-4 text-electric" />
                  {video.posterUrl ? "Trocar capa" : "Enviar capa"}
                </span>
              </DropZone>
              <button
                type="button"
                onClick={remove}
                className="inline-flex items-center gap-1.5 self-start rounded-md py-1 text-xs font-medium text-[#ff9a9a] hover:text-[#ffb3b3]"
              >
                <Trash2 aria-hidden className="size-3.5" /> Remover vídeo
              </button>
            </>
          )}
        </div>
      </div>
      {upload.notices.length > 0 && (
        <ul role="status" className="mt-2 space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
          {upload.notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-xs text-mist">{withVideo ? HINT_WITH_VIDEO : HINT_WITHOUT_VIDEO}</p>
    </div>
  );
}
