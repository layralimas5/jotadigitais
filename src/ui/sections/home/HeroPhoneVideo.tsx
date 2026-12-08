import { Pause, Play } from "lucide-react";
import type { SiteVideo } from "@/domain/site-video";
import { useAmbientVideo } from "@/ui/hooks/useAmbientVideo";
import { cn } from "@/ui/lib/cn";

interface PlaybackButtonProps {
  playing: boolean;
  onToggle: () => void;
}

/**
 * Um botão só para tocar e pausar, para o foco do teclado não se perder na troca. Parado, fica grande no meio da
 * capa; tocando, vira um botão pequeno no canto, para quem quiser parar o movimento.
 */
function PlaybackButton({ playing, onToggle }: PlaybackButtonProps) {
  const Icon = playing ? Pause : Play;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={playing ? "Pausar vídeo" : "Tocar vídeo"}
      className={cn(
        // Halo escuro sob o contorno de foco: ele continua visível sobre qualquer cor do vídeo.
        "absolute grid place-items-center rounded-full transition-[background-color,scale] duration-200 focus-visible:ring-[3px] focus-visible:ring-black/70",
        playing
          ? "right-2.5 bottom-2.5 size-10 bg-black/55 text-white ring-1 ring-white/20 backdrop-blur hover:bg-black/75 sm:right-3 sm:bottom-3"
          : "top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 bg-white/90 text-ink shadow-xl shadow-black/40 hover:scale-105 hover:bg-white sm:size-16",
      )}
    >
      <Icon aria-hidden className={cn("fill-current", playing ? "size-4" : "ml-0.5 size-6 sm:size-7")} />
    </button>
  );
}

/**
 * Celular do topo com o vídeo do Jota na tela (9:16, o formato pedido no painel). No celular de quem visita ele é
 * compacto; do tablet para cima, do tamanho do perfil ilustrativo. O vídeo é só ilustração: leitor de tela ignora.
 */
export function HeroPhoneVideo({ video }: { video: SiteVideo }) {
  const playback = useAmbientVideo(video.url);
  return (
    <div className="relative w-[12.5rem] rounded-[1.9rem] border border-white/15 bg-gradient-to-b from-zinc-800 to-zinc-950 p-2 shadow-[0_30px_80px_-24px_rgb(39_153_255/0.55)] sm:w-[17.5rem] sm:rounded-[2.6rem] sm:p-2.5 sm:shadow-[0_40px_120px_-30px_rgb(39_153_255/0.55)]">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[1.5rem] bg-zinc-950 sm:rounded-[2.1rem]">
        <video
          ref={playback.videoRef}
          aria-hidden
          muted
          loop
          playsInline
          autoPlay={playback.autoplay}
          preload="none"
          poster={video.posterUrl || undefined}
          disablePictureInPicture
          onError={playback.onError}
          className="size-full object-cover"
        />
        <span aria-hidden className="pointer-events-none absolute top-2 left-1/2 h-4 w-16 -translate-x-1/2 rounded-full bg-black sm:h-5 sm:w-20" />
        {!playback.failed && <PlaybackButton playing={playback.playing} onToggle={playback.toggle} />}
      </div>
    </div>
  );
}
