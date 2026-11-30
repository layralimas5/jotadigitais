import { SmilePlus, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { AdminRole } from "@/domain/admin-user";
import { REACTION_EMOJIS, groupReactions, nextReaction, reactionOf, withReaction, type MessageReaction, type ReactionEmoji } from "@/domain/reaction";
import { cn } from "@/ui/lib/cn";

interface MessageReactionsProps {
  reactions: readonly MessageReaction[];
  /** Quem está vendo: a curtida dele aparece destacada e é a que muda. */
  role: AdminRole;
  /** Nome que aparece ao passar o mouse em cada curtida. */
  nameOf: (reaction: MessageReaction) => string;
  /** Grava a curtida; nulo tira. Devolve falso quando não deu certo (a tela volta ao que era). */
  onReact: (emoji: ReactionEmoji | null) => Promise<boolean>;
  /** Só olhar (prévia do "Ver como"): mostra as curtidas sem deixar mexer. */
  readOnly?: boolean;
  /** Lado do balão: as curtidas acompanham. */
  align?: "start" | "end";
  /** Rótulo do botão para leitor de tela, ex.: "Curtir a mensagem do Jota". */
  label: string;
}

interface Optimistic {
  base: readonly MessageReaction[];
  value: MessageReaction[];
}

/** Curtidas da mensagem (no máximo uma por pessoa, como no WhatsApp) e o botão para curtir. */
export function MessageReactions({ reactions, role, nameOf, onReact, readOnly, align = "start", label }: MessageReactionsProps) {
  const [optimistic, setOptimistic] = useState<Optimistic | null>(null);
  const [picking, setPicking] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const firstEmojiRef = useRef<HTMLButtonElement>(null);
  // A curtida otimista vale até a lista do servidor mudar (recarregou depois de gravar).
  const shown = optimistic && optimistic.base === reactions ? optimistic.value : reactions;
  const groups = groupReactions(shown, role, nameOf);
  const mine = reactionOf(shown, role);

  useClosePicker(picking, rootRef, () => setPicking(false));
  useEffect(() => {
    if (picking) firstEmojiRef.current?.focus();
  }, [picking]);

  const react = async (picked: ReactionEmoji) => {
    setPicking(false);
    const emoji = nextReaction(mine, picked);
    setOptimistic({ base: reactions, value: withReaction(shown, role, null, emoji) });
    if (!(await onReact(emoji))) setOptimistic(null);
  };

  if (readOnly && groups.length === 0) return null;

  return (
    <div ref={rootRef} className={cn("mt-2 flex flex-wrap items-center gap-1.5", align === "end" && "justify-end")}>
      {groups.map((group) => (
        <button
          key={group.emoji}
          type="button"
          disabled={readOnly}
          aria-pressed={group.mine}
          onClick={() => void react(group.emoji)}
          title={group.people.join(", ")}
          aria-label={`${group.emoji} de ${group.people.join(" e ")}${readOnly ? "" : group.mine ? ". Tocar tira a sua curtida" : ". Tocar para reagir igual"}`}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-electric disabled:cursor-default",
            group.mine ? "border-electric/50 bg-electric/15 text-white" : "border-line-strong bg-ink/60 text-fog enabled:hover:text-white",
          )}
        >
          <span aria-hidden>{group.emoji}</span>
          {group.people.length > 1 && <span className="text-xs tabular-nums">{group.people.length}</span>}
        </button>
      ))}
      {!readOnly &&
        (picking ? (
          <div role="group" aria-label="Escolha a reação" className="inline-flex items-center gap-0.5 rounded-full border border-line-strong bg-ink p-0.5 shadow-lg shadow-black/30">
            {REACTION_EMOJIS.map((emoji, index) => (
              <button
                key={emoji}
                ref={index === 0 ? firstEmojiRef : undefined}
                type="button"
                aria-pressed={mine === emoji}
                aria-label={mine === emoji ? `Tirar a reação ${emoji}` : `Reagir com ${emoji}`}
                onClick={() => void react(emoji)}
                className={cn(
                  "grid size-8 place-items-center rounded-full text-lg transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-electric motion-reduce:transition-none motion-reduce:hover:scale-100",
                  mine === emoji && "bg-electric/20",
                )}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              aria-label="Fechar as reações"
              onClick={() => setPicking(false)}
              className="grid size-8 place-items-center rounded-full text-mist hover:text-white focus-visible:outline-2 focus-visible:outline-electric"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={label}
            title="Curtir"
            onClick={() => setPicking(true)}
            className="grid size-7 place-items-center rounded-full text-mist transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-electric"
          >
            <SmilePlus aria-hidden className="size-4" />
          </button>
        ))}
    </div>
  );
}

/** Fecha a escolha de reação com Esc ou tocando fora. */
function useClosePicker(open: boolean, rootRef: RefObject<HTMLDivElement | null>, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closeRef.current();
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, rootRef]);
}
