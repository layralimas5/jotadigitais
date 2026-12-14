import { useEffect, useId, useState } from "react";
import { getTagMessages, saveTagMessage } from "@/application/admin-use-cases";
import { DESCRIPTION_VARIABLES, fillDescriptionTemplate, type DescriptionValues } from "@/domain/account-description";
import { TAG_MESSAGE_MAX } from "@/domain/tag-message";
import { publishTagMessage, replaceTagMessages, useTagMessages } from "@/ui/hooks/useTagMessages";
import { cn } from "@/ui/lib/cn";
import { useAdminDeps } from "../admin-view";
import { useAdminQuery } from "../hooks";
import { useToast } from "../toast";
import type { ColorableTag } from "./TagColorPicker";

/** Carrega as mensagens pelo acesso do painel (inclusive no ambiente de teste) e entrega a cópia que o site usa. */
export function useAdminTagMessages() {
  const state = useAdminQuery(getTagMessages, "tag-messages");
  const loaded = state.status === "success" ? state.data : null;
  useEffect(() => {
    if (loaded) replaceTagMessages(loaded);
  }, [loaded]);
  return useTagMessages();
}

/** Dados de uma conta qualquer, só para a prévia mostrar como as variáveis ficam. */
const PREVIEW_VALUES: DescriptionValues = { rede: "TikTok", nicho: "humor", seguidores: "12.500", curtidas: "180.000", pais: "Brasil" };

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric";
const variablesHint = DESCRIPTION_VARIABLES.map((key) => `{${key}}`).join(", ");

/**
 * Mensagem da tag no "Sobre esta conta": toda conta com a tag mostra o texto como parágrafo extra, depois da
 * descrição normal. Vale para todas as contas com a tag, já salvas ou não.
 */
export function TagMessageEditor({ tag }: { tag: ColorableTag }) {
  const deps = useAdminDeps();
  const toast = useToast();
  const messages = useTagMessages();
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const saved = messages[tag.key] ?? "";
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const text = draft ?? saved;
  const changed = text.trim() !== saved.trim();
  const preview = text.trim() ? fillDescriptionTemplate(text.trim(), PREVIEW_VALUES) : "";

  const save = async (next: string) => {
    setSaving(true);
    try {
      const stored = await saveTagMessage(deps, { key: tag.key, message: next });
      publishTagMessage(tag.key, stored);
      setDraft(null);
      toast.show(stored ? `Mensagem da tag "${tag.label}" salva.` : `A tag "${tag.label}" ficou sem mensagem.`, "success");
    } catch (error) {
      console.error("Falha ao salvar a mensagem da tag", error);
      toast.show(error instanceof Error ? error.message : "Não foi possível salvar a mensagem.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-5 border-t border-line pt-4">
      <label htmlFor={fieldId} className="text-xs font-medium text-fog">
        Mensagem na descrição
      </label>
      <p id={hintId} className="mt-1 text-xs leading-relaxed text-mist">
        Entra no fim do “Sobre esta conta” de toda conta com a tag {tag.label}. Use {variablesHint} para os dados de cada conta. Em branco, não
        entra nada.
      </p>
      <textarea
        id={fieldId}
        aria-describedby={hintId}
        value={text}
        maxLength={TAG_MESSAGE_MAX}
        disabled={saving}
        rows={3}
        placeholder="Ex.: Conta pronta para afiliados da Shopee: {seguidores} seguidores de {nicho} no {rede}."
        onChange={(event) => setDraft(event.target.value)}
        className="mt-2 w-full rounded-xl border border-line-strong bg-ink px-3 py-2.5 text-sm leading-relaxed text-white placeholder:text-mist/70 focus:border-electric focus:outline-none disabled:opacity-60"
      />
      <p className="mt-1 text-right text-[0.7rem] text-mist">
        {text.length}/{TAG_MESSAGE_MAX}
      </p>
      {preview && (
        <figure className="mt-2 rounded-xl border border-line bg-white/[0.02] p-3">
          <figcaption className="text-[0.7rem] font-medium text-mist">Prévia (com dados de exemplo)</figcaption>
          <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-fog">{preview}</p>
        </figure>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {changed && (
          <button
            type="button"
            disabled={saving}
            onClick={() => save(text)}
            className={cn("inline-flex h-9 items-center rounded-full bg-white px-4 text-sm font-semibold text-ink transition-opacity disabled:opacity-40", focusRing)}
          >
            {saving ? "Salvando..." : "Salvar mensagem"}
          </button>
        )}
        {saved && (
          <button
            type="button"
            disabled={saving}
            onClick={() => save("")}
            className={cn("inline-flex h-9 items-center rounded-full border border-line-strong px-4 text-sm text-fog hover:text-white disabled:opacity-40", focusRing)}
          >
            Tirar mensagem
          </button>
        )}
      </div>
    </div>
  );
}
