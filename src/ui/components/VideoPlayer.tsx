import { ExternalLink, VideoOff } from "lucide-react";
import { videoEmbedOf } from "@/domain/course";
import { buttonClasses } from "@/ui/components/Button";

const FRAME = "relative aspect-video w-full overflow-hidden rounded-2xl border border-line bg-black";

interface VideoPlayerProps {
  url: string | null;
  title: string;
  /** O que aparece no lugar do player quando não há vídeo. */
  emptyText?: string;
}

/** YouTube, Vimeo, Drive e Panda em player embutido; arquivo de vídeo toca direto; o resto abre fora. */
export function VideoPlayer({ url, title, emptyText = "Esta aula não tem vídeo. O conteúdo está no texto e nos materiais abaixo." }: VideoPlayerProps) {
  if (!url) {
    return (
      <div className={`${FRAME} grid place-items-center`}>
        <p className="flex flex-col items-center gap-2 px-6 text-center text-sm text-mist">
          <VideoOff aria-hidden className="size-6" />
          {emptyText}
        </p>
      </div>
    );
  }
  const embed = videoEmbedOf(url);
  if (embed.kind === "iframe") {
    return (
      <div className={FRAME}>
        <iframe
          src={embed.src}
          title={`Vídeo: ${title}`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full"
        />
      </div>
    );
  }
  if (embed.kind === "file") {
    return (
      <div className={FRAME}>
        <video src={embed.src} controls preload="metadata" playsInline className="absolute inset-0 size-full" aria-label={`Vídeo: ${title}`} />
      </div>
    );
  }
  return (
    <div className={`${FRAME} grid place-items-center`}>
      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <p className="text-sm text-fog">O vídeo abre no site onde ele está hospedado.</p>
        <a href={embed.src} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "primary" })}>
          <ExternalLink aria-hidden className="size-4" /> Assistir o vídeo
        </a>
      </div>
    </div>
  );
}
