// Confere o campo "Link da conta" com prefixo fixo: digitar só o usuário, colar @usuario ou o link inteiro.
// Uso: npm run test:profile-link (Node 22.18+ roda TypeScript direto).
import assert from "node:assert/strict";
import { test } from "node:test";
import { followProfileLink, loginUserOf, profileUserOf, readProfileLink, switchProfileLinkPlatform } from "../src/domain/profile-link.ts";

test("só o usuário vira o link da rede escolhida", () => {
  assert.deepEqual(readProfileLink("nome", "tiktok"), { platform: "tiktok", url: "https://www.tiktok.com/@nome" });
  assert.deepEqual(readProfileLink("maria.santos", "instagram"), { platform: "instagram", url: "https://www.instagram.com/maria.santos" });
  assert.deepEqual(readProfileLink("canal", "youtube"), { platform: "youtube", url: "https://www.youtube.com/@canal" });
  assert.deepEqual(readProfileLink("minhapagina", "facebook"), { platform: "facebook", url: "https://www.facebook.com/minhapagina" });
});

test("@ e espaços a mais saem", () => {
  for (const typed of ["@nome", "@@nome", " nome ", "@ nome", "/nome"]) {
    assert.equal(readProfileLink(typed, "tiktok").url, "https://www.tiktok.com/@nome", typed);
  }
});

test("campo vazio ou só @ não vira link", () => {
  for (const typed of ["", "   ", "@", "@@"]) {
    assert.deepEqual(readProfileLink(typed, "instagram"), { platform: "instagram", url: "" }, typed);
  }
});

test("link inteiro colado perde o que vem depois do usuário", () => {
  assert.equal(readProfileLink("https://www.tiktok.com/@nome?_t=8abc&_r=1", "tiktok").url, "https://www.tiktok.com/@nome");
  assert.equal(readProfileLink("https://www.tiktok.com/@nome/video/7312345", "tiktok").url, "https://www.tiktok.com/@nome");
  assert.equal(readProfileLink("https://www.instagram.com/nome/?igsh=MXZ1", "instagram").url, "https://www.instagram.com/nome");
  assert.equal(readProfileLink("https://youtube.com/@canal/videos?si=xyz", "youtube").url, "https://www.youtube.com/@canal");
  assert.equal(readProfileLink("https://m.facebook.com/minhapagina?mibextid=ZbWKwL", "facebook").url, "https://www.facebook.com/minhapagina");
});

test("link sem https, com http, m. ou .com.br também vale", () => {
  assert.equal(readProfileLink("tiktok.com/@nome", "tiktok").url, "https://www.tiktok.com/@nome");
  assert.equal(readProfileLink("http://instagram.com/nome", "instagram").url, "https://www.instagram.com/nome");
  assert.equal(readProfileLink("m.youtube.com/@canal", "youtube").url, "https://www.youtube.com/@canal");
  assert.equal(readProfileLink("www.tiktok.com.br/@nome", "tiktok").url, "https://www.tiktok.com/@nome");
});

test("link de outra rede troca a rede", () => {
  assert.deepEqual(readProfileLink("https://www.instagram.com/nome/", "tiktok"), { platform: "instagram", url: "https://www.instagram.com/nome" });
  assert.deepEqual(readProfileLink("youtube.com/@canal", "instagram"), { platform: "youtube", url: "https://www.youtube.com/@canal" });
  assert.deepEqual(readProfileLink("fb.com/pagina", "tiktok"), { platform: "facebook", url: "https://www.facebook.com/pagina" });
});

test("link fora do formato do prefixo fica inteiro, com https", () => {
  assert.deepEqual(readProfileLink("vm.tiktok.com/ZMabc123/", "instagram"), { platform: "tiktok", url: "https://vm.tiktok.com/ZMabc123/" });
  assert.equal(readProfileLink("https://www.youtube.com/channel/UCabc", "youtube").url, "https://www.youtube.com/channel/UCabc");
  assert.equal(readProfileLink("https://www.instagram.com/p/Cxyz/", "instagram").url, "https://www.instagram.com/p/Cxyz/");
  assert.equal(readProfileLink("https://www.facebook.com/share/1AbC/", "facebook").url, "https://www.facebook.com/share/1AbC/");
});

test("perfil do Facebook por número guarda o id", () => {
  assert.equal(readProfileLink("https://www.facebook.com/profile.php?id=100012345", "tiktok").url, "https://www.facebook.com/profile.php?id=100012345");
  assert.equal(profileUserOf("https://www.facebook.com/profile.php?id=100012345", "facebook"), "profile.php?id=100012345");
});

test("usuário com nome de caminho reservado ainda é usuário", () => {
  assert.equal(readProfileLink("p", "instagram").url, "https://www.instagram.com/p");
  assert.equal(readProfileLink("share", "facebook").url, "https://www.facebook.com/share");
});

test("site que não é rede: com https fica como está; sem, é usuário", () => {
  assert.deepEqual(readProfileLink("https://exemplo.com/x", "tiktok"), { platform: "tiktok", url: "https://exemplo.com/x" });
  assert.equal(readProfileLink("loja.oficial", "instagram").url, "https://www.instagram.com/loja.oficial");
});

test("o campo mostra o usuário quando o link cabe no prefixo da rede", () => {
  assert.equal(profileUserOf("", "tiktok"), "");
  assert.equal(profileUserOf("https://www.tiktok.com/@nome", "tiktok"), "nome");
  assert.equal(profileUserOf("https://www.instagram.com/nome/", "instagram"), "nome");
  assert.equal(profileUserOf("http://www.youtube.com/@canal", "youtube"), "canal");
  assert.equal(profileUserOf("https://www.tiktok.com/@nome", "instagram"), null);
  assert.equal(profileUserOf("https://vm.tiktok.com/ZMabc/", "tiktok"), null);
  assert.equal(profileUserOf("https://www.youtube.com/channel/UCabc", "youtube"), null);
});

test("digitar letra a letra mostra exatamente o que foi digitado", () => {
  for (const platform of ["tiktok", "instagram", "youtube", "facebook"] as const) {
    let shown = "";
    for (const letter of "joao.silva_01") {
      const { url } = readProfileLink(shown + letter, platform);
      shown = profileUserOf(url, platform) ?? url;
    }
    assert.equal(shown, "joao.silva_01", platform);
  }
});

test("trocar a rede leva o usuário para o novo prefixo", () => {
  assert.equal(switchProfileLinkPlatform("https://www.tiktok.com/@nome", "tiktok", "instagram"), "https://www.instagram.com/nome");
  assert.equal(switchProfileLinkPlatform("https://www.instagram.com/nome/", "instagram", "youtube"), "https://www.youtube.com/@nome");
  assert.equal(switchProfileLinkPlatform("", "tiktok", "facebook"), "");
  assert.equal(switchProfileLinkPlatform("https://vm.tiktok.com/ZMabc/", "tiktok", "instagram"), "https://vm.tiktok.com/ZMabc/");
});

test("usuário do login acompanha o link enquanto não foi digitado à mão", () => {
  const empty = { platform: "tiktok", url: "" } as const;
  const first = { platform: "tiktok", url: "https://www.tiktok.com/@nom" } as const;
  const second = { platform: "tiktok", url: "https://www.tiktok.com/@nome" } as const;
  assert.equal(followProfileLink("", empty, first), "nom");
  assert.equal(followProfileLink("nom", first, second), "nome");
  assert.equal(followProfileLink("outro.login", first, second), "outro.login");
  assert.equal(followProfileLink("nome", second, empty), "");
  assert.equal(followProfileLink("nome", second, { platform: "tiktok", url: "https://vm.tiktok.com/ZMabc" }), "nome");
  assert.equal(followProfileLink("nome", second, { platform: "instagram", url: "https://www.instagram.com/nome" }), "nome");
});

test("página do Facebook por id não vira usuário de login", () => {
  assert.equal(loginUserOf({ platform: "facebook", url: "https://www.facebook.com/profile.php?id=123" }), "");
  assert.equal(loginUserOf({ platform: "facebook", url: "https://www.facebook.com/minhapagina" }), "minhapagina");
});
