import { AlertTriangle, DownloadCloud, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { lookupAccountProfile, uploadImage, type AdminDeps } from "@/application/admin-use-cases";
import { formatCount } from "@/domain/account";
import type { Platform } from "@/domain/platform";
import type { ProfileLinkInput } from "@/domain/profile-link";
import { canLookupProfile, insightsOf, isProfileLink, type ProfileLookup, type StoredProfileImages } from "@/domain/profile-lookup";
import { Button } from "@/ui/components/Button";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { InlineError } from "../components/AdminUi";
import { useMutation } from "../hooks";
import { formatDate } from "../lib/dates";
import { blobFromDataUrl } from "../lib/data-url";
import { prepareImage } from "../lib/prepare-image";
import { ProfileLinkField, type ProfileLinkChange } from "./ProfileLinkField";

export interface ImportedProfile {
  profile: ProfileLookup;
  /** Imagens já enviadas para o nosso armazenamento; a que não subir fica de fora. */
  images: StoredProfileImages;
}

/** A imagem vem da rede como data URL: passa pelo mesmo tratamento (WebP, tamanho) das fotos enviadas à mão. */
async function storeImage(deps: AdminDeps, dataUrl: string | null, name: string): Promise<string | null> {
  if (!dataUrl) return null;
  try {
    const blob = blobFromDataUrl(dataUrl);
    const prepared = await prepareImage(new File([blob], name, { type: blob.type }));
    return (await uploadImage(deps, prepared, "accounts")).url;
  } catch (error) {
    console.error(`Imagem "${name}" não foi salva`, error);
    return null;
  }
}

async function storeImages(deps: AdminDeps, profile: ProfileLookup): Promise<StoredProfileImages> {
  const [avatarUrl, coverUrl, ...postUrls] = await Promise.all([
    storeImage(deps, profile.avatarDataUrl, "perfil"),
    storeImage(deps, profile.coverDataUrl, "capa"),
    ...profile.postDataUrls.map((dataUrl, index) => storeImage(deps, dataUrl, `post-${index + 1}`)),
  ]);
  return { avatarUrl: avatarUrl ?? null, coverUrl: coverUrl ?? null, postUrls: postUrls.filter((url): url is string => url !== null) };
}

async function importProfile(deps: AdminDeps, url: string): Promise<ImportedProfile> {
  const profile = await lookupAccountProfile(deps, url);
  return { profile, images: await storeImages(deps, profile) };
}

function imageNotesOf({ profile, images }: ImportedProfile): string[] {
  const notes: string[] = [];
  if (!profile.avatarDataUrl) notes.push("A rede não mandou a foto de perfil: envie a foto à mão.");
  else if (!images.avatarUrl) notes.push("A foto de perfil veio, mas não foi salva. Tente de novo ou envie à mão.");
  const lostPosts = profile.postDataUrls.length - images.postUrls.length;
  if (lostPosts > 0 || (profile.coverDataUrl && !images.coverUrl)) notes.push("Algumas imagens do mockup não foram salvas. Tente de novo ou envie à mão.");
  return notes;
}

function notesOf(imported: ImportedProfile): string[] {
  const { profile } = imported;
  const notes = imageNotesOf(imported);
  if (profile.approximate) notes.push("A rede mostra alguns números arredondados. Confira o valor exato no app antes de salvar.");
  if (profile.platform === "youtube") notes.push("Horas de exibição e monetização não são públicas: preencha pelo YouTube Studio.");
  else notes.push("Monetização não aparece no perfil público: marque à mão se a conta já recebe.");
  if (profile.platform === "instagram") notes.push("As fotos da grade do Instagram não vêm na busca: envie no mockup do celular.");
  return notes;
}

function ImportSummary({ imported }: { imported: ImportedProfile }) {
  const { profile } = imported;
  const numbers = [
    { label: profile.platform === "youtube" ? "Inscritos" : "Seguidores", value: profile.followers },
    { label: "Seguindo", value: profile.following },
    { label: "Curtidas", value: profile.likes },
    { label: "Publicações", value: profile.posts },
    { label: "Vídeos", value: profile.videos },
    { label: "Visualizações", value: profile.views },
  ].filter((item): item is { label: string; value: number } => item.value !== null);
  const insights = insightsOf(profile);

  return (
    <div role="status" className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.05] p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-white">
        <PlatformGlyph platform={profile.platform} className="size-4" /> {profile.displayName}
        <span className="text-mist">{profile.handle}</span>
      </p>
      <p className="mt-0.5 text-xs text-mist">Dados preenchidos abaixo. Revise e salve.</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {numbers.map((item) => (
          <div key={item.label} className="rounded-xl bg-black/30 px-2.5 py-2">
            <dt className="text-[0.68rem] text-mist">{item.label}</dt>
            <dd className="font-display text-sm font-semibold text-white tabular-nums">{formatCount(item.value)}</dd>
          </div>
        ))}
      </dl>
      {insights.length > 0 && (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-fog">
            <Sparkles aria-hidden className="size-3.5 text-electric-soft" /> Análise rápida
          </p>
          <dl className="mt-1.5 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            {insights.map((insight) => (
              <div key={insight.label} className="flex justify-between gap-3 border-b border-white/[0.05] py-1">
                <dt className="text-mist">{insight.label}</dt>
                <dd className="text-white tabular-nums">{insight.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <ul className="mt-3 space-y-1">
        {notesOf(imported).map((note) => (
          <li key={note} className="flex gap-1.5 text-xs text-fog">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber-300" /> {note}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ProfileImportProps {
  platform: Platform;
  url: string;
  syncedAt: string | null;
  error?: string;
  onLinkChange: (next: ProfileLinkInput) => void;
  onImported: (imported: ImportedProfile) => void;
}

const LOOKUP_HINT =
  "Digite só o usuário e clique em Puxar dados, ou cole o link inteiro, que a busca começa sozinha. Seguidores, nome, foto, bio e as capas das últimas publicações vêm do perfil público. O site mostra um botão para o cliente abrir a conta.";

const MANUAL_HINT =
  "Digite só o nome da página ou cole o link inteiro. No Facebook os dados ainda não vêm sozinhos: preencha nome, @, foto e números à mão. O site mostra um botão para o cliente abrir a conta.";

/**
 * Link do perfil + botão que puxa seguidores, curtidas, foto e o resto direto da rede.
 * Colou o link (ou o @), a busca roda sozinha; digitando, ela espera o botão ou o Enter para não buscar um usuário pela metade.
 */
export function ProfileImport({ platform, url, syncedAt, error, onLinkChange, onImported }: ProfileImportProps) {
  const lookup = useMutation(importProfile);
  const [last, setLast] = useState<ImportedProfile | null>(null);
  const canLookup = canLookupProfile(platform);
  const canFetch = url.trim().length > 0 && !lookup.pending;
  // O link que já foi buscado (ou que veio salvo com dados puxados): não busca de novo só por abrir a ficha.
  const fetchedUrl = useRef(syncedAt ? url.trim() : "");
  const onImportedRef = useRef(onImported);
  useEffect(() => {
    onImportedRef.current = onImported;
  });

  const run = async (target = url) => {
    if (target.trim().length === 0 || lookup.pending) return;
    fetchedUrl.current = target.trim();
    const imported = await lookup.run(target);
    if (!imported) return;
    // A busca troca o link pelo endereço oficial do perfil: esse também já está buscado.
    fetchedUrl.current = imported.profile.profileUrl.trim();
    setLast(imported);
    onImportedRef.current(imported);
  };

  const onChange = (next: ProfileLinkInput, change: ProfileLinkChange) => {
    onLinkChange(next);
    if (change === "paste" && isProfileLink(next.url) && next.url !== fetchedUrl.current) void run(next.url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <ProfileLinkField
          platform={platform}
          url={url}
          error={error}
          hint={canLookup ? LOOKUP_HINT : MANUAL_HINT}
          className="min-w-0 flex-1"
          onChange={onChange}
          onEnter={() => {
            if (canLookup) void run();
          }}
        />
        {canLookup && (
          <Button type="button" variant="secondary" size="lg" className="shrink-0 sm:mt-7" disabled={!canFetch} onClick={() => void run()}>
            {lookup.pending ? (
              <RefreshCw aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <DownloadCloud aria-hidden className="size-4" />
            )}
            {lookup.pending ? "Buscando…" : syncedAt ? "Atualizar dados" : "Puxar dados"}
          </Button>
        )}
      </div>

      {syncedAt && !last && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist">
          Números puxados da rede em {formatDate(syncedAt)}.
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-electric-soft hover:underline">
              Abrir perfil <ExternalLink aria-hidden className="size-3" />
            </a>
          )}
        </p>
      )}
      {lookup.error && <InlineError message={lookup.error.message} />}
      {last && !lookup.error && <ImportSummary imported={last} />}
    </div>
  );
}
