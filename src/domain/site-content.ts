/**
 * Todo texto do site que o Jota edita pela aba Site do painel.
 * O padrão abaixo é o texto original: vale até a primeira edição e para qualquer campo que faltar no que foi salvo.
 *
 * Marcadores trocados na hora de mostrar: {dias} (garantia), {instagram} e {seguidores_shop}.
 * Na página do pedido também valem {nome} (primeiro nome do cliente) e {conta} (o @ comprado).
 */

import { EMPTY_DESCRIPTION_TEMPLATES, type DescriptionTemplates } from "./account-description";
import type { LeadSource } from "./lead";
import type { PaymentPlan } from "./payment";
import type { Platform } from "./platform";
import { STOCK_CATEGORIES, type StockCategory } from "./stock";
import { NO_SITE_VIDEO, type SiteVideo } from "./site-video";

export interface TitleBlock {
  eyebrow: string;
  title: string;
  description: string;
}

export interface TextCard {
  title: string;
  text: string;
}

/** Card com um texto para conta de TikTok e outro para as demais redes. */
export interface PlatformCard {
  title: string;
  tiktok: string;
  other: string;
}

export interface SiteImage {
  url: string;
  alt: string;
}

/** O que a pergunta explica: o selo da conta com esse assunto ganha o link "Entenda" que abre a resposta. */
export const FAQ_TOPICS = [
  "tiktok-shop-full",
  "tiktok-shop-pilot",
  "tiktok-monetized",
  "instagram-shop",
  "instagram-monetized",
  "youtube-monetized",
] as const;

export type FaqTopic = (typeof FAQ_TOPICS)[number];

export const FAQ_TOPIC_LABEL: Record<FaqTopic, string> = {
  "tiktok-shop-full": "TikTok Shop ativo",
  "tiktok-shop-pilot": "TikTok Shop piloto",
  "tiktok-monetized": "TikTok monetizado",
  "instagram-shop": "Instagram Shop",
  "instagram-monetized": "Instagram monetizado",
  "youtube-monetized": "YouTube monetizado",
};

export const isFaqTopic = (value: unknown): value is FaqTopic => (FAQ_TOPICS as readonly unknown[]).includes(value);

/** Âncora da pergunta na página da conta (`#duvida-tiktok-monetized`). */
export const faqAnchorOf = (topic: FaqTopic) => `duvida-${topic}`;

export interface FaqEntry {
  question: string;
  answer: string;
  /** Só aparece nas páginas de conta do TikTok (ex.: Shop piloto). */
  tiktokOnly: boolean;
  /** Selo da conta que esta pergunta explica; nulo quando não explica nenhum. */
  topic: FaqTopic | null;
}

/** Provas abaixo dos botões do topo: mais que isso quebra em linhas demais no celular. */
export const MAX_PROOF_POINTS = 6;

/** Ícones que o Jota escolhe para cada prova. "auto" escolhe pelo texto (WhatsApp, e-mail, Pix...). */
export const PROOF_ICONS = [
  "auto",
  "shield",
  "badge",
  "users",
  "wallet",
  "card",
  "mail",
  "whatsapp",
  "zap",
  "clock",
  "lock",
  "star",
  "headset",
  "check",
  "trending",
] as const;

export type ProofIcon = (typeof PROOF_ICONS)[number];

export interface ProofPoint {
  text: string;
  icon: ProofIcon;
}

/** O botão abre o WhatsApp do Jota com a mensagem pronta ou leva a um link (página do site ou endereço externo). */
export const PAGE_BUTTON_ACTIONS = ["whatsapp", "link"] as const;
export type PageButtonAction = (typeof PAGE_BUTTON_ACTIONS)[number];

export interface PageButton {
  label: string;
  action: PageButtonAction;
  /** Mensagem que já vai escrita no WhatsApp (só no botão de WhatsApp). */
  message: string;
  /** "/catalogo" para uma página do site ou "https://..." para fora dele (só no botão de link). */
  url: string;
}

/** Cards da vitrine: um com todas as contas e um por tipo de estoque. */
export const CATALOG_CARDS = ["all", ...STOCK_CATEGORIES] as const;
export type CatalogCard = (typeof CATALOG_CARDS)[number];

/** Frase dos cards da vitrine: com mais que isso o card cresce demais no celular. */
export const CATALOG_CARD_TEXT_MAX = 50;
/** Nome do card: curto para caber em uma linha no celular. */
export const CATALOG_CARD_NAME_MAX = 30;

/** Mais botões que isso viram uma fila no celular. O primeiro é o destaque; os outros, secundários. */
export const MAX_PAGE_BUTTONS = 3;
/** Passos da página de parceiro: até seis cabem em duas linhas de três. */
export const MAX_PARTNER_STEPS = 6;
/** Página Quem sou eu: destaques em até duas linhas de três e fotos numa grade de até seis. */
export const MAX_ABOUT_HIGHLIGHTS = 6;
export const MAX_ABOUT_PHOTOS = 6;

export interface SiteContent {
  seo: { title: string; description: string };
  hero: {
    badge: string;
    title: string;
    /** Parte final do título, com o degradê da marca. */
    titleHighlight: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    /** De 1 a 6 frases curtas abaixo dos botões, cada uma com seu ícone. */
    proofPoints: ProofPoint[];
    phoneName: string;
    phoneHandle: string;
    chipTitle: string;
    chipText: string;
    statLabel: string;
    statValue: string;
    /** Vídeo opcional na tela do celular. Sem ele, a tela mostra o perfil e o celular some no celular de quem visita. */
    phoneVideo: SiteVideo;
  };
  problem: {
    eyebrow: string;
    title: string;
    /** Continuação do título, em cinza. */
    titleMuted: string;
    description: string;
    fromScratchTitle: string;
    fromScratch: string[];
    fromScratchImage: SiteImage;
    withUsTitle: string;
    withUs: string[];
    withUsImage: SiteImage;
  };
  featured: TitleBlock & { allButton: string };
  howItWorks: { eyebrow: string; title: string; steps: [TextCard, TextCard, TextCard, TextCard] };
  results: TitleBlock & { disclaimer: string };
  /** Elogios da ouvidoria que o Jota pôs no site; o botão leva para a página Ouvidoria. */
  praise: TitleBlock & { button: string };
  guarantee: TitleBlock & { items: [TextCard, TextCard, TextCard, TextCard] };
  faq: TitleBlock & { items: FaqEntry[] };
  finalCta: { titleLine1: string; titleLine2: string; button: string };
  footer: { tagline: string; slogan: string; disclaimer: string };
  /** Página que o cliente vê depois de fechar o pedido, antes e depois de pagar. */
  orderPage: {
    titleAwaiting: string;
    titlePaid: string;
    reserved: string;
    /** Primeiro card: o título é um só, o texto muda com a forma de pagamento escolhida. */
    paymentStepTitle: string;
    paymentStepText: Record<PaymentPlan, string>;
    /** Aviso junto ao botão de pagar no cartão: o banco pede confirmação no app e o cliente precisa voltar à InfinitePay. */
    cardBankConfirmation: string;
    steps: [TextCard, TextCard];
  };
  /** Vitrine (/contas): topo, cards dos tipos de conta e os botões do "Me avise quando chegar". */
  catalogPage: TitleBlock & {
    /** Fim do título, com o degradê da marca. Vazio: o título fica todo branco. */
    titleHighlight: string;
    /** Card abaixo do texto de apoio. Aceita {dias}. */
    securityTitle: string;
    securityText: string;
    /** Botão que abre ali mesmo os passos da compra (os mesmos de Como funciona, na página inicial). */
    howItWorksButton: string;
    /** Cards dos tipos de conta: quantas tem de cada um e, ao tocar, a vitrine mostra só aquele tipo. */
    categoriesTitle: string;
    categoriesHint: string;
    /** Frase curta de cada card, abaixo do nome do tipo (até CATALOG_CARD_TEXT_MAX caracteres). */
    cardTexts: Record<CatalogCard, string>;
    /** Nome de cada card (até CATALOG_CARD_NAME_MAX caracteres). Também vira o título da lista quando o card é escolhido. */
    cardNames: Record<CatalogCard, string>;
    /** Selo do card sem conta disponível. */
    soldOutBadge: string;
    /** Selo do tipo tirado da vitrine na aba Contas. */
    unavailableBadge: string;
    /** Lista vazia: nenhuma conta com os filtros escolhidos. */
    emptyTitle: string;
    emptyText: string;
    /** Botão quando nenhum tipo está esgotado. */
    alertButton: string;
    /** Botão com mais de um tipo esgotado. */
    soldOutButton: string;
    /** Botão com um tipo esgotado só: {tipo} vira o nome dele. */
    soldOutOneButton: string;
    /** Card "o que é cada tipo de TikTok", que abre na primeira visita à vitrine e pelo botão guideButton. */
    guideTitle: string;
    guideIntro: string;
    guideFull: string;
    guidePilot: string;
    guideMonetized: string;
    guideNone: string;
    guideButton: string;
    guideClose: string;
    /** Vitrine desligada (entre uma remessa e outra): nenhuma conta aparece e o site mostra o aviso abaixo. */
    closed: boolean;
    /** Tipos de estoque fora da vitrine (ex.: só TikTok), com o resto aparecendo normal. */
    hiddenCategories: StockCategory[];
    /** Ordem dos cards de tipo na vitrine, escolhida em Contas > Ajustar vitrine. */
    categoryOrder: StockCategory[];
    /** "Me avise quando chegar": desligado, os botões da lista de espera somem do site. */
    waitlist: boolean;
    closedTitle: string;
    closedMessage: string;
    /** Mensagem para a comunidade quando a vitrine volta: {link} vira o endereço da vitrine. */
    reopenMessage: string;
  };
  /** Ficha do cliente no checkout: a pergunta de origem e as opções que aparecem nela. */
  checkoutPage: {
    sourceQuestion: string;
    /** Com uma opção só, ela já vem marcada. */
    sources: LeadSource[];
    /** Aviso para quem marca que mora fora do Brasil (proxy, emulador...). */
    abroadTitle: string;
    abroadNotice: string;
    /** Link no fim do aviso que abre o WhatsApp do Jota com a mensagem pronta. */
    abroadHelpLabel: string;
    abroadHelpMessage: string;
    /** Aviso da conta criada fora do Brasil, para qualquer cliente (inclusive quem mora no Brasil): {pais} vira o país da conta. */
    foreignTitle: string;
    foreignNotice: string;
    /** Confirmação antes de pagar conta de TikTok monetizada sem TikTok Shop. */
    monetizedTitle: string;
    monetizedNotice: string;
    monetizedConfirm: string;
    /** Leva para a vitrine com as contas de TikTok com Shop. */
    monetizedShopButton: string;
  };
  /** Página /seja-parceiro: explica a parceria e leva ao WhatsApp do Jota com a mensagem pronta. */
  partnerPage: TitleBlock & {
    steps: TextCard[];
    perksTitle: string;
    perks: string[];
    ctaTitle: string;
    ctaText: string;
    /** Aparecem no topo e no fim da página, na mesma ordem. */
    buttons: PageButton[];
  };
  /** Página /quem-sou-eu: quem está por trás da loja, com foto, história, fotos e botões. */
  aboutPage: TitleBlock & {
    /** Foto principal. Sem foto (url vazia), a página mostra a marca no lugar. */
    photo: SiteImage;
    storyTitle: string;
    /** Parágrafos separados por uma linha em branco. */
    story: string;
    highlightsTitle: string;
    /** Nenhum: a parte de destaques some. */
    highlights: TextCard[];
    /** Nenhuma: a galeria some. */
    gallery: SiteImage[];
    /** Aparecem no topo e no fim da página, na mesma ordem. */
    buttons: PageButton[];
  };
  /** Página de cada conta (/contas/...): a vitrine de venda. */
  accountPage: {
    /** Botão para o perfil real da conta, quando ela tem o link cadastrado. {rede} vira TikTok, Instagram... */
    profileLink: string;
    priceLabel: string;
    pixLine: string;
    /** {parcelas} vira o máximo de parcelas no cartão. */
    cardLine: string;
    cardNote: string;
    available: string;
    reserved: string;
    sold: string;
    buyButton: string;
    /** Botão "Comprar" da barra fixa no celular, que aparece quando o botão principal sai da tela. */
    mobileBuyButton: string;
    cartButton: string;
    /** Depois que a conta entrou no carrinho, o mesmo botão leva até ele. */
    inCartButton: string;
    /** {canal} vira WhatsApp ou Instagram, conforme o contato cadastrado. */
    questionButton: string;
    /** Mensagem que já vai escrita no WhatsApp. {conta} vira o @ da conta. */
    questionMessage: string;
    otherButton: string;
    perkDelivery: TextCard;
    perkGuarantee: PlatformCard;
    perkSupport: PlatformCard;
    /** Aviso da caixa de compra só nas contas do Instagram: o que não pode mudar durante a garantia. Aceita {dias}. Vazio esconde. */
    instagramWarranty: string;
    aboutTitle: string;
    /**
     * Texto de "Sobre esta conta" por tipo de conta, para conta sem texto próprio. Vazio: o site monta o texto
     * automático com os números. Aceita {rede}, {nicho}, {seguidores}, {curtidas} e {pais}.
     */
    descriptionTemplates: DescriptionTemplates;
    nicheNote: string;
    /** Quadro "O que esta conta tem": explica o Shop e a monetização da conta. O título vale para todas as redes. */
    tiktokStatus: { title: string; full: string; pilot: string; none: string; monetized: string; notMonetized: string };
    /** earnings: formas de ganhar com a conta, no lugar dos "sem Shop" e "não monetizada", que não vendem. */
    instagramStatus: { shop: string; noShop: string; monetized: string; notMonetized: string; earnings: string };
    youtubeStatus: { monetized: string; notMonetized: string };
    specsTitle: string;
    /** Linhas iguais em toda conta de cada rede, entre os números e a data do anúncio. */
    fixedSpecs: Record<Platform, { label: string; value: string }[]>;
    includedTitle: string;
    /** Itens fixos de cada rede. Monetização, conta profissional e afins entram sozinhos, pelos dados da conta. */
    included: Record<Platform, string[]>;
    deliveryTitle: string;
    /** Null: usa os quatro passos de Como funciona. */
    deliverySteps: [TextCard, TextCard, TextCard, TextCard] | null;
    faqTitle: string;
    relatedTitle: string;
  };
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  seo: {
    title: "Jota Digitais | Contas de TikTok com TikTok Shop liberado",
    description:
      "Contas brasileiras de TikTok com a Central de Criadores do TikTok Shop já ativa. Escolha, pague no Pix ou em até 12x e receba o acesso no seu WhatsApp.",
  },
  hero: {
    badge: "Central de Criadores do TikTok Shop já liberada",
    title: "Sua conta no TikTok Shop,",
    titleHighlight: "já aprovada.",
    subtitle:
      "Pule a fila de análise que recusa a maioria dos pedidos. Escolha uma conta com o Shop ativo, troque nome, @ e foto, e comece a afiliar produtos e ganhar comissão hoje.",
    primaryCta: "Ver contas disponíveis",
    secondaryCta: "Como funciona",
    proofPoints: [
      { text: "Seguidores reais e brasileiros", icon: "auto" },
      { text: "Pix ou até 12x no cartão", icon: "auto" },
      { text: "Acesso entregue no seu WhatsApp", icon: "auto" },
    ],
    phoneName: "Sua Loja Aqui",
    phoneHandle: "@sualoja.aqui",
    chipTitle: "Shop ativo",
    chipText: "Sem nova solicitação",
    statLabel: "Pedidos recusados pelo TikTok",
    statValue: "~60%",
    phoneVideo: NO_SITE_VIDEO,
  },
  problem: {
    eyebrow: "Por que comprar pronta",
    title: "Criar do zero custa tempo.",
    titleMuted: "E pode terminar em recusa.",
    description:
      "O TikTok recusa boa parte dos pedidos para entrar no Shop. Com a conta pronta, você pula direto para a parte que dá dinheiro.",
    fromScratchTitle: "Criando sua própria conta",
    fromScratch: [
      "Meses postando para crescer a conta",
      "Pedido de acesso ao Shop sem garantia de aprovação",
      "Cerca de 60% das solicitações recusadas",
      "Recomeçar do zero a cada recusa",
    ],
    fromScratchImage: {
      url: "/images/tiktok-shop-rejeitada.webp",
      alt: "Print do TikTok Shop: Sua solicitação de conta foi rejeitada. No momento, você não se qualifica para o acesso de criador do TikTok Shop.",
    },
    withUsTitle: "Com uma conta Jota Digitais",
    withUs: [
      "Conta ativa com seguidores reais e brasileiros",
      "Central de Criadores do TikTok Shop já liberada",
      "Sem documentos vinculados à conta",
      "Você troca nome, @ e foto e já pode vender",
    ],
    withUsImage: {
      url: "/images/tiktok-shop-central.webp",
      alt: "Print do TikTok Shop: Central de criadores do TikTok Shop, publique seu primeiro vídeo com produtos à venda.",
    },
  },
  featured: {
    eyebrow: "Disponíveis agora",
    title: "Contas prontas para vender",
    description: "Cada conta é única. Quando alguém compra, ela sai da vitrine.",
    allButton: "Ver todas",
  },
  howItWorks: {
    eyebrow: "Como funciona",
    title: "Da escolha à primeira venda em quatro passos",
    steps: [
      { title: "Escolha a conta", text: "Veja seguidores, curtidas e o status do Shop de cada conta antes de decidir." },
      {
        title: "Pague no Pix ou no cartão",
        text: "À vista no Pix ou parcelado em até 12x. A conta fica reservada para você.",
      },
      {
        title: "Receba o acesso no WhatsApp",
        text: "Com o pagamento confirmado, login e senha chegam no WhatsApp que você informou.",
      },
      {
        title: "Deixe com a sua cara",
        text: "Troque nome, @ e foto, afilie produtos na vitrine e comece a ganhar comissão.",
      },
    ],
  },
  results: {
    eyebrow: "Resultados de clientes",
    title: "Quem comprou, já está vendendo",
    description: "Prints reais: resultados de clientes e contas entregues prontas para usar.",
    disclaimer:
      "Resultados individuais. O ganho depende do nicho, dos produtos escolhidos e da frequência de postagem. Não há garantia de faturamento. Nos perfis entregues, nome, @ e foto foram desfocados para preservar os novos donos.",
  },
  praise: {
    eyebrow: "Elogios de clientes",
    title: "O que falam da Jota Digitais",
    description: "Mensagens que os clientes mandaram pela ouvidoria. Só o primeiro nome aparece, para preservar quem comprou.",
    button: "Deixar meu elogio",
  },
  guarantee: {
    eyebrow: "Garantia",
    title: "Compra segura, do Pix ao primeiro vídeo",
    description: "Você não fica sozinho depois do pagamento. A conta chega conferida e com suporte para começar.",
    items: [
      {
        title: "{dias} dias de garantia",
        text: "Se a conta não tiver o Shop ativo na entrega, você recebe outra ou o dinheiro de volta.",
      },
      {
        title: "Acesso completo",
        text: "Você recebe login e senha e passa a ser o único dono. Trocamos o e-mail da conta para o seu.",
      },
      {
        title: "Conta conferida",
        text: "Cada conta é verificada antes de ir para a vitrine: Shop liberado e seguidores ativos.",
      },
      { title: "Suporte na troca", text: "Ajudamos você a trocar nome, @, foto e a fazer a primeira afiliação." },
    ],
  },
  faq: {
    eyebrow: "Dúvidas",
    title: "Perguntas frequentes",
    description: "Não achou o que procurava? Fale com a gente no Instagram.",
    items: [
      {
        question: "Posso mudar o nome, o @ e a foto da conta?",
        answer:
          "Pode. Depois da compra a conta é sua: você altera nome de usuário, foto e bio como quiser e se cadastra no TikTok Shop com os seus dados.",
        tiktokOnly: false,
        topic: null,
      },
      {
        question: "O que é o Shop piloto?",
        answer:
          "Contas com menos de {seguidores_shop} seguidores estão no modo piloto (fase beta) do TikTok Shop. Tudo funciona normalmente, só alguns produtos ainda não ficam disponíveis para afiliação até a conta crescer.",
        tiktokOnly: true,
        topic: "tiktok-shop-pilot",
      },
      {
        question: "O nicho da conta importa?",
        answer:
          "Não. Você pode mudar o tipo de conteúdo e falar com qualquer público. Os seguidores também não precisam ser de um gênero específico.",
        tiktokOnly: false,
        topic: null,
      },
      {
        question: "Vou perder seguidores quando trocar os dados?",
        answer: "Não. Os seguidores são reais e brasileiros e continuam na conta depois da troca de nome e foto.",
        tiktokOnly: false,
        topic: null,
      },
      {
        question: "Como recebo a conta?",
        answer: "Assim que o pagamento é confirmado, enviamos login, senha e o passo a passo para o WhatsApp informado na compra.",
        tiktokOnly: false,
        topic: null,
      },
      {
        question: "Quais as formas de pagamento?",
        answer: "Pix à vista ou cartão de crédito em até 12x (com juros da operadora).",
        tiktokOnly: false,
        topic: null,
      },
    ],
  },
  finalCta: {
    titleLine1: "Pare de esperar aprovação.",
    titleLine2: "Comece a vender esta semana.",
    button: "Escolher minha conta",
  },
  footer: {
    tagline: "Contas de TikTok, Instagram, YouTube e Facebook conferidas e prontas para você usar.",
    slogan: "Jesus é o caminho, a verdade e a vida.",
    disclaimer: "Não somos afiliados, patrocinados ou endossados pelo TikTok ou pela ByteDance.",
  },
  orderPage: {
    titleAwaiting: "Pedido recebido, {nome}!",
    titlePaid: "Pagamento confirmado, {nome}!",
    reserved: "A conta {conta} está reservada para você.",
    paymentStepTitle: "Confirmação do pagamento",
    paymentStepText: {
      pix: "O Pix é confirmado assim que cai na conta.",
      card: "No cartão, a confirmação é automática assim que a InfinitePay aprova.",
      two_cards: "Cada cartão é confirmado automaticamente assim que é aprovado.",
      card_pix: "O cartão é confirmado na hora; o Pix, assim que cai na conta.",
    },
    cardBankConfirmation:
      "Se o banco pedir confirmação da compra, confirme no app do banco e volte para a tela de pagamento da InfinitePay. Só saia de lá quando aparecer \"Pagamento aprovado\".",
    steps: [
      {
        title: "Acesso no seu WhatsApp",
        text: "Login, senha e o passo a passo chegam no WhatsApp que você informou na compra.",
      },
      { title: "Deixe a conta com a sua cara", text: "Troque nome, @ e foto e afilie seus primeiros produtos na vitrine." },
    ],
  },
  catalogPage: {
    eyebrow: "Nosso catálogo",
    title: "Encontre sua",
    titleHighlight: "próxima conta",
    description:
      "Contas de TikTok, Instagram, YouTube e Facebook prontas para usar. Veja os números de cada uma, escolha a sua e receba o acesso no WhatsApp.",
    securityTitle: "Mais segurança na sua compra",
    securityText: "Toda conta é conferida antes de entrar na vitrine e tem {dias} dias de garantia.",
    howItWorksButton: "Entenda como funciona a compra",
    categoriesTitle: "Escolha o tipo de conta",
    categoriesHint: "Cada tipo serve para um objetivo. Toque em um para ver só as contas dele.",
    cardTexts: {
      all: "Todas as redes e tipos numa lista só",
      shop_full: "Todos os produtos do Shop liberados",
      shop_pilot: "Shop ativo, com alguns limites",
      tiktok_monetized: "Recebe pelos vídeos, sem Shop",
      tiktok: "Perfil com seguidores, sem Shop",
      instagram: "Perfis com seguidores para divulgar",
      youtube: "Canais com inscritos e vídeos no ar",
      facebook: "Páginas e perfis com seguidores",
    },
    cardNames: {
      all: "Todas as contas",
      shop_full: "TikTok Shop ativo",
      shop_pilot: "TikTok Shop piloto",
      tiktok_monetized: "TikTok monetizado",
      tiktok: "TikTok sem Shop",
      instagram: "Instagram",
      youtube: "YouTube",
      facebook: "Facebook",
    },
    soldOutBadge: "Esgotado",
    unavailableBadge: "Indisponível no momento",
    emptyTitle: "Nenhuma conta com esses filtros",
    emptyText: "Tente outra rede social, outro país ou outra faixa de seguidores. Entram contas novas toda semana.",
    alertButton: "Me avise quando chegar conta",
    soldOutButton: "Me avise quando chegar o que está esgotado",
    soldOutOneButton: "Me avise quando chegar {tipo}",
    guideTitle: "O que é cada conta de TikTok",
    guideIntro: "Confira a diferença para levar a conta certa para o que você quer fazer.",
    guideFull: "Já vende como afiliada no TikTok Shop, com todos os produtos liberados.",
    guidePilot: "O TikTok Shop já está ativo para vender como afiliada. Alguns produtos só liberam quando a conta cresce.",
    guideMonetized: "Recebe do TikTok pelas visualizações. Não tem TikTok Shop.",
    guideNone: "Não dá para vender produtos como afiliada por ela. Você leva o perfil e os seguidores.",
    guideButton: "O que é cada tipo de conta?",
    guideClose: "Entendi",
    closed: false,
    hiddenCategories: [],
    categoryOrder: [...STOCK_CATEGORIES],
    waitlist: false,
    closedTitle: "Estoque esgotado por enquanto",
    closedMessage:
      "Todas as contas foram vendidas e estamos preparando uma remessa nova. Volte em breve ou acompanhe as novidades pelo nosso Instagram.",
    reopenMessage: "Remessa nova no ar! Contas novas acabaram de entrar na vitrine da Jota Digitais. Corre para garantir a sua: {link}",
  },
  checkoutPage: {
    sourceQuestion: "Como você conheceu a Jota Digitais?",
    sources: ["referral"],
    abroadTitle: "Mora fora do Brasil? Leia antes de comprar",
    abroadNotice:
      "As contas são do Brasil. Para usar de outro país sem bloqueio, você precisa ter antes um proxy com IP do Brasil e um emulador (celular virtual). Sem isso, a rede pode limitar ou bloquear a conta. Ficou com dúvida? Fale com a gente no WhatsApp antes de pagar.",
    abroadHelpLabel: "Saiba mais",
    abroadHelpMessage:
      "Olá Jota! Eu moro em outro país e preciso saber do que preciso para trabalhar em contas do Brasil ou de outros países.",
    foreignTitle: "Conta de fora do Brasil ({pais}). Leia antes de comprar",
    foreignNotice:
      "País da conta: {pais}. Se você não mora nesse país, mesmo morando no Brasil, precisa ter antes um proxy com IP desse país e um emulador (celular virtual) para usar sem bloqueio. Sem isso, a rede pode limitar ou bloquear a conta. Ficou com dúvida? Fale com a gente no WhatsApp antes de pagar.",
    monetizedTitle: "Essa conta não tem TikTok Shop",
    monetizedNotice: "Ela recebe do TikTok pelas visualizações, mas não vende produtos.",
    monetizedConfirm: "Entendi, quero essa",
    monetizedShopButton: "Ver contas com Shop",
  },
  partnerPage: {
    eyebrow: "Seja parceiro",
    title: "Você tem as contas. A gente vende.",
    description:
      "Tem contas de TikTok, Instagram, YouTube ou Facebook? A Jota Digitais anuncia, atende o cliente e entrega. Você recebe a sua parte de cada venda no Pix.",
    steps: [
      {
        title: "Chame no WhatsApp",
        text: "Conte quais contas você tem, de qual rede e com quantos seguidores. A gente responde e combina a sua parte.",
      },
      {
        title: "A gente anuncia e vende",
        text: "Suas contas entram na vitrine do site com fotos e números. Atendimento, pagamento e entrega ficam com a gente.",
      },
      {
        title: "Você recebe no Pix",
        text: "Quando a venda é finalizada, depois do prazo de garantia do comprador, a sua parte vai para a sua chave Pix.",
      },
    ],
    perksTitle: "Por que ser parceiro",
    perks: [
      "Atendimento, pagamento e entrega por nossa conta",
      "Suas contas na vitrine com fotos e números",
      "Garantia para quem compra, o que ajuda a vender",
      "Repasse no Pix, venda por venda",
    ],
    ctaTitle: "Quer ser parceiro?",
    ctaText: "Chame o Jota no WhatsApp. A mensagem já vai pronta, é só enviar.",
    buttons: [
      {
        label: "Quero ser parceiro",
        action: "whatsapp",
        message: "Olá, Jota! Vim pelo site e quero ser parceiro da Jota Digitais. Tenho contas para vender.",
        url: "",
      },
    ],
  },
  aboutPage: {
    eyebrow: "Quem sou eu",
    title: "Prazer, eu sou o Jota.",
    description:
      "Estou por trás da Jota Digitais: separo cada conta, confiro os números, atendo você no WhatsApp e acompanho a entrega até o fim.",
    photo: { url: "", alt: "Foto do Jota, fundador da Jota Digitais" },
    storyTitle: "Minha história",
    story:
      "A Jota Digitais nasceu para encurtar o caminho de quem quer vender pelas redes sociais. Em vez de começar do zero e esperar meses, você já começa com uma conta pronta, com seguidores e liberada para vender.\n\nCada conta passa por mim antes de entrar na vitrine. E depois da compra você não fica sozinho: o atendimento é pelo WhatsApp e a compra tem garantia.",
    highlightsTitle: "Como eu trabalho",
    highlights: [
      { title: "Conta conferida", text: "Antes de entrar na vitrine, cada conta tem os números e o acesso conferidos." },
      { title: "Atendimento de perto", text: "Você fala direto comigo no WhatsApp, antes e depois da compra." },
      { title: "Compra com garantia", text: "Se algo der errado no prazo de garantia, eu resolvo com você." },
    ],
    gallery: [],
    buttons: [
      {
        label: "Falar comigo no WhatsApp",
        action: "whatsapp",
        message: "Olá, Jota! Vim pela página Quem sou eu e quero saber mais sobre as contas.",
        url: "",
      },
      { label: "Ver as contas", action: "link", message: "", url: "/contas" },
    ],
  },
  accountPage: {
    profileLink: "Ver a conta no {rede}",
    priceLabel: "Valor da conta",
    pixLine: "À vista no Pix",
    cardLine: "Ou em até {parcelas}x no cartão",
    cardNote: "(juros da operadora)",
    available: "Disponível. Unidade única: quando alguém compra, ela sai da vitrine.",
    reserved: "Esta conta está reservada por outro cliente.",
    sold: "Esta conta já foi vendida.",
    buyButton: "Comprar esta conta",
    mobileBuyButton: "Comprar",
    cartButton: "Adicionar ao carrinho",
    inCartButton: "No carrinho · ver carrinho",
    questionButton: "Tirar dúvida no {canal}",
    questionMessage: "Olá! Tenho uma dúvida sobre a conta {conta}.",
    otherButton: "Ver outras contas",
    perkDelivery: { title: "Entrega pelo WhatsApp", text: "Login, senha e passo a passo logo após a confirmação do pagamento." },
    perkGuarantee: {
      title: "{dias} dias de garantia",
      tiktok: "Shop inativo na entrega? Você recebe outra conta ou o dinheiro de volta.",
      other: "Conta diferente do anunciado na entrega? Você recebe outra ou o dinheiro de volta.",
    },
    perkSupport: {
      title: "Suporte na troca",
      tiktok: "Ajudamos a trocar nome, @, foto e a fazer a primeira afiliação.",
      other: "Ajudamos a trocar nome, @, foto e a deixar a conta com a sua cara.",
    },
    instagramWarranty:
      "Conta do Instagram: durante os {dias} dias de garantia, não altere nada na conta (e-mail, senha, foto, nome ou @). Depois disso, pode mudar tudo.",
    aboutTitle: "Sobre esta conta",
    descriptionTemplates: EMPTY_DESCRIPTION_TEMPLATES,
    nicheNote: "O nicho é só o conteúdo de hoje. Você pode mudar o tipo de publicação e o público que quer atingir.",
    tiktokStatus: {
      title: "O que esta conta tem",
      full: "A conta já vende como afiliada no TikTok Shop, com todos os produtos liberados.",
      pilot: "O TikTok Shop já está ativo e funciona para vender como afiliada. Por ser piloto, alguns produtos só liberam quando a conta cresce.",
      none: "Esta conta não tem o TikTok Shop: não dá para vender produtos como afiliada por ela. Você leva o perfil e os seguidores.",
      monetized: "A conta já recebe dinheiro do TikTok pelas visualizações dos vídeos (Programa de Recompensas para Criadores).",
      notMonetized: "A conta ainda não recebe do TikTok pelas visualizações dos vídeos.",
    },
    instagramStatus: {
      shop: "A conta já tem a loja do Instagram ativa: dá para marcar produtos nos posts e vender pelo perfil.",
      noShop: "Esta conta não tem a loja do Instagram ativa. Você leva o perfil e os seguidores.",
      monetized: "A conta já recebe dinheiro do Instagram (bônus, assinaturas ou presentes).",
      notMonetized: "A conta ainda não recebe dinheiro do Instagram.",
      earnings:
        "Dá para ganhar com a conta de várias formas: publis e parcerias com marcas, divulgação de produtos como afiliado, anúncios pagos e venda dos seus próprios produtos ou serviços.",
    },
    youtubeStatus: {
      monetized: "O canal está no Programa de Parcerias do YouTube e já recebe pelos anúncios dos vídeos.",
      notMonetized: "O canal ainda não está no Programa de Parcerias do YouTube: não recebe pelos anúncios. A ficha técnica mostra quanto falta.",
    },
    specsTitle: "Ficha técnica",
    fixedSpecs: {
      tiktok: [
        { label: "Central de Criadores", value: "Ativa" },
        { label: "Origem dos seguidores", value: "Brasil" },
        { label: "Documentos vinculados", value: "Nenhum" },
        { label: "Troca de nome, @ e foto", value: "Liberada" },
      ],
      instagram: [{ label: "Troca de nome, @ e foto", value: "Liberada" }],
      youtube: [{ label: "Troca de nome, @ e foto", value: "Liberada" }],
      facebook: [{ label: "Troca de nome, @ e foto", value: "Liberada" }],
    },
    includedTitle: "O que está incluso",
    included: {
      tiktok: [
        "Seguidores reais e brasileiros",
        "Sem documentos vinculados",
        "Troca livre de nome, @ e foto",
        "Login e senha entregues pelo WhatsApp",
      ],
      instagram: ["Troca livre de nome, @ e foto", "Login e senha entregues pelo WhatsApp", "Receba o e-mail vinculado à conta ou altere para outro e-mail de sua titularidade"],
      youtube: ["Acesso de proprietário ao canal", "Troca livre de nome, @ e foto", "Login e senha entregues pelo WhatsApp"],
      facebook: ["Troca livre de nome, @ e foto", "Login e senha entregues pelo WhatsApp"],
    },
    deliveryTitle: "Como você recebe",
    deliverySteps: null,
    faqTitle: "Dúvidas sobre a compra",
    relatedTitle: "Você também pode gostar",
  },
};

export type SiteSectionKey = keyof SiteContent;

export interface ContentTokens {
  guaranteeDays: number;
  instagramHandle: string;
  fullShopMinFollowers: number;
}

/** Troca {dias}, {instagram} e {seguidores_shop} pelos valores atuais da loja. */
export function fillTokens(text: string, tokens: ContentTokens): string {
  return text
    .replaceAll("{dias}", String(tokens.guaranteeDays))
    .replaceAll("{instagram}", tokens.instagramHandle)
    .replaceAll("{seguidores_shop}", tokens.fullShopMinFollowers.toLocaleString("pt-BR"));
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function mergeTree(saved: unknown, defaults: unknown): unknown {
  if (!isPlainObject(defaults)) return saved === undefined ? defaults : saved;
  if (!isPlainObject(saved)) return defaults;
  const merged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(defaults)) merged[key] = mergeTree(saved[key], value);
  return merged;
}

/** A página de parceiro tinha um botão só (button + whatsappMessage): vira o primeiro da lista, com o texto que o Jota salvou. */
function upgradePartnerPage(saved: Record<string, unknown>): Record<string, unknown> {
  const page = saved.partnerPage;
  if (!isPlainObject(page) || "buttons" in page || typeof page.button !== "string") return saved;
  const [fallback] = DEFAULT_SITE_CONTENT.partnerPage.buttons;
  const message = typeof page.whatsappMessage === "string" ? page.whatsappMessage : (fallback?.message ?? "");
  return { ...saved, partnerPage: { ...page, buttons: [{ label: page.button, action: "whatsapp", message, url: "" }] } };
}

/** Texto de fábrica do topo da vitrine antes do chamado "Muito seco a parte da vitrine". */
const RETIRED_CATALOG_INTRO: Readonly<Record<string, string>> = {
  eyebrow: "Vitrine",
  title: "Contas disponíveis",
  description: "TikTok, Instagram, YouTube e Facebook. Cada conta é única e conferida antes de entrar na vitrine.",
};

/**
 * Vitrine salva antes do topo novo (sem titleHighlight). Salvar qualquer seção grava o site inteiro, então o texto de
 * fábrica antigo ficou salvo sem o Jota ter mexido: o que ainda é igual a ele sai e o padrão novo entra. Título que ele
 * escreveu fica, sem o degradê novo, para "próxima conta" não aparecer colado nele. Salvo de novo, não passa mais aqui.
 */
function upgradeCatalogIntro(saved: Record<string, unknown>): Record<string, unknown> {
  const page = saved.catalogPage;
  if (!isPlainObject(page) || "titleHighlight" in page) return saved;
  const kept = Object.fromEntries(Object.entries(page).filter(([key, value]) => RETIRED_CATALOG_INTRO[key] !== value));
  return { ...saved, catalogPage: "title" in kept ? { ...kept, titleHighlight: "" } : kept };
}

/**
 * Junta o que foi salvo por cima do padrão, campo a campo. Listas salvas substituem a lista padrão inteira.
 * Assim um conteúdo salvo antes de existir um campo novo continua válido.
 */
export function mergeWithDefaults(saved: unknown): unknown {
  return mergeTree(isPlainObject(saved) ? upgradeCatalogIntro(upgradePartnerPage(saved)) : saved, DEFAULT_SITE_CONTENT);
}

/** Endereço que o botão de link aceita: uma página do site ("/catalogo") ou um endereço https. */
export function isPageButtonUrl(url: string): boolean {
  if (/^\/(?!\/)/.test(url)) return true;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
