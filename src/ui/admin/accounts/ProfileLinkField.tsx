import { useId, type ClipboardEvent, type KeyboardEvent } from "react";
import type { Platform } from "@/domain/platform";
import { PROFILE_LINK_PREFIX, profileUserOf, readProfileLink, type ProfileLinkInput } from "@/domain/profile-link";
import { cn } from "@/ui/lib/cn";

export type ProfileLinkChange = "typing" | "paste";

interface ProfileLinkFieldProps {
  platform: Platform;
  url: string;
  hint: string;
  error?: string;
  className?: string;
  onChange: (next: ProfileLinkInput, change: ProfileLinkChange) => void;
  onEnter: () => void;
}

const PROTOCOL_AND_WWW = "https://www.";

/** No celular o "https://www." some para sobrar espaço para o usuário; ele continua no link salvo. */
function LinkPrefix({ id, inputId, prefix }: { id: string; inputId: string; prefix: string }) {
  return (
    <label id={id} htmlFor={inputId} className="shrink-0 cursor-text pl-4 text-mist select-none">
      <span className="hidden sm:inline">{PROTOCOL_AND_WWW}</span>
      {prefix.slice(PROTOCOL_AND_WWW.length)}
    </label>
  );
}

/**
 * Link do perfil com o começo fixo da rede escolhida: o Jota digita só o usuário.
 * Colar troca o campo inteiro (link, @usuario ou usuário); link que não cabe no prefixo aparece inteiro.
 */
export function ProfileLinkField({ platform, url, hint, error, className, onChange, onEnter }: ProfileLinkFieldProps) {
  const id = useId();
  const user = profileUserOf(url, platform);
  const prefix = PROFILE_LINK_PREFIX[platform];
  const describedBy = [user !== null && `${id}-prefix`, error ? `${id}-error` : `${id}-hint`].filter(Boolean).join(" ");

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").trim();
    if (!pasted) return;
    event.preventDefault();
    onChange(readProfileLink(pasted, platform), "paste");
  };

  /** Enter busca os dados em vez de enviar o formulário inteiro. */
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onEnter();
  };

  return (
    <div className={className}>
      <label id={`${id}-label`} htmlFor={id} className="text-sm font-medium text-fog">
        Link da conta
      </label>
      <div
        className={cn(
          "mt-2 flex h-12 w-full items-center overflow-hidden rounded-xl border bg-ink transition-colors",
          error ? "border-alert/70 focus-within:border-alert" : "border-line-strong focus-within:border-electric",
        )}
      >
        {user !== null && <LinkPrefix id={`${id}-prefix`} inputId={id} prefix={prefix} />}
        <input
          id={id}
          name="profileUrl"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="nome"
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={cn("h-full min-w-0 flex-1 bg-transparent pr-4 text-white placeholder:text-mist/70 focus:outline-none", user === null && "pl-4")}
          value={user ?? url}
          onChange={(event) => onChange(readProfileLink(event.target.value, platform), "typing")}
          onPaste={onPaste}
          onKeyDown={onKeyDown}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-[#ff7a7a]">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-mist">
          {hint}
        </p>
      )}
    </div>
  );
}
