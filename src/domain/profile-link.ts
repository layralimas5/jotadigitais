import type { Platform } from "./platform";

/** Começo fixo do link de perfil em cada rede: no campo, o Jota digita só o usuário. */
export const PROFILE_LINK_PREFIX: Record<Platform, string> = {
  tiktok: "https://www.tiktok.com/@",
  instagram: "https://www.instagram.com/",
  youtube: "https://www.youtube.com/@",
  facebook: "https://www.facebook.com/",
};

/** O link montado a partir do que foi digitado ou colado, e a rede dele. */
export interface ProfileLinkInput {
  platform: Platform;
  url: string;
}

/** Endereços de cada rede, já sem www./m./web. e com .com.br virando .com, como a busca de dados entende. */
const PLATFORM_OF_HOST: Readonly<Record<string, Platform>> = {
  "tiktok.com": "tiktok",
  "vm.tiktok.com": "tiktok",
  "vt.tiktok.com": "tiktok",
  "instagram.com": "instagram",
  "youtube.com": "youtube",
  "youtu.be": "youtube",
  "facebook.com": "facebook",
  "fb.com": "facebook",
};

/** Começos de link que não são perfil (post, reel, grupo, compartilhamento): esses ficam inteiros. */
const NON_PROFILE_PATHS: Readonly<Partial<Record<Platform, ReadonlySet<string>>>> = {
  instagram: new Set(["p", "reel", "reels", "stories", "explore", "tv"]),
  facebook: new Set(["share", "people", "groups", "pages", "watch", "reel", "events", "photo", "photos", "story.php", "permalink.php", "photo.php"]),
};

const LINK_PATTERN = /^(?:https?:\/\/)?([^/?#]+)([^?#]*)(\?[^#]*)?/i;
const PROTOCOL = /^https?:\/\//i;

interface NetworkLink {
  platform: Platform;
  segments: string[];
  query: string;
  /** O link como veio, sempre com https://. */
  url: string;
}

function parseNetworkLink(text: string): NetworkLink | null {
  const match = LINK_PATTERN.exec(text);
  const host = match?.[1]
    ?.toLowerCase()
    .replace(/^(www|m|web)\./, "")
    .replace(/\.com\.br$/, ".com");
  const platform = host ? PLATFORM_OF_HOST[host] : undefined;
  if (!match || !platform) return null;
  return {
    platform,
    segments: (match[2] ?? "").split("/").filter(Boolean),
    query: match[3] ?? "",
    url: `https://${text.replace(PROTOCOL, "")}`,
  };
}

const withoutAt = (segment: string) => segment.replace(/^@+/, "") || null;

/** O usuário dentro do link, ou nulo quando o link não segue o formato com o prefixo (link curto, post, canal antigo). */
function userOf({ platform, segments, query }: NetworkLink): string | null {
  const [first, ...rest] = segments;
  if (!first) return null;
  if (platform === "tiktok" || platform === "youtube") return first.startsWith("@") ? withoutAt(first) : null;
  if (platform === "facebook" && first === "profile.php") return `${first}${query}`;
  const notProfile = NON_PROFILE_PATHS[platform]?.has(first.toLowerCase()) && (rest.length > 0 || query !== "");
  return notProfile ? null : withoutAt(first);
}

/** Link no formato do prefixo, sem o que vem depois do usuário (vídeo, ?igsh=, ?_t=); fora dele, o link inteiro. */
function canonicalUrlOf(link: NetworkLink): string {
  const user = userOf(link);
  return user === null ? link.url : `${PROFILE_LINK_PREFIX[link.platform]}${user}`;
}

/**
 * Lê o campo do link: aceita só o usuário, @usuario ou o link inteiro.
 * Link de outra rede troca a rede; link fora do formato (curto, de canal) fica inteiro para a busca resolver.
 */
export function readProfileLink(text: string, platform: Platform): ProfileLinkInput {
  const compact = text.replace(/\s+/g, "");
  const link = parseNetworkLink(compact);
  if (link) return { platform: link.platform, url: canonicalUrlOf(link) };
  if (PROTOCOL.test(compact)) return { platform, url: compact };
  const user = compact.replace(/^[@/]+/, "");
  if (!user) return { platform, url: "" };
  const typed = parseNetworkLink(`${PROFILE_LINK_PREFIX[platform]}${user}`);
  return { platform, url: typed ? canonicalUrlOf(typed) : "" };
}

/**
 * O que aparece no campo depois do prefixo da rede. Nulo quando o link não cabe no prefixo
 * (link curto, de outra rede ou de canal antigo): aí o campo mostra o link inteiro.
 */
export function profileUserOf(url: string, platform: Platform): string | null {
  const text = url.trim();
  if (!text) return "";
  const link = parseNetworkLink(text);
  return link && link.platform === platform ? userOf(link) : null;
}

/** Trocar a rede leva o usuário já digitado para o prefixo da nova rede; link fora do formato fica como está. */
export function switchProfileLinkPlatform(url: string, from: Platform, to: Platform): string {
  const user = profileUserOf(url, from);
  return user === null ? url : readProfileLink(user, to).url;
}

/** O usuário que serve de login na rede; página do Facebook aberta por id (profile.php) não tem um. */
export function loginUserOf({ platform, url }: ProfileLinkInput): string {
  const user = profileUserOf(url, platform);
  return user === null || user.startsWith("profile.php") ? "" : user;
}

/**
 * O usuário do login acompanha o link enquanto estiver vazio ou igual ao do link anterior.
 * O que foi digitado à mão fica, e link sem usuário (curto, de post) não apaga o que já estava.
 */
export function followProfileLink(username: string, previous: ProfileLinkInput, next: ProfileLinkInput): string {
  const current = username.trim();
  if (current !== "" && current !== loginUserOf(previous)) return username;
  const user = loginUserOf(next);
  return user === "" && next.url.trim() !== "" ? username : user;
}
