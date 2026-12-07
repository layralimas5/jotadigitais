-- Tabela de preços das contas, pedida pelo Jota: "1k Shop piloto R$ 420, 2k Shop ativo R$ 520, e assim por diante".
-- Cada linha é uma faixa: tipo da conta (o mesmo do estoque, ver domain/stock.ts) a partir de tantos seguidores
-- custa tal valor. O Jota liga e desliga cada faixa. A ficha da conta sugere o preço da faixa ativa com o maior
-- mínimo que a conta alcança; o preço continua sendo gravado na própria conta.
-- Só o painel lê e grava: quem tem acesso a Contas. O site nunca lê esta tabela.

create table public.account_pricing_rules (
  id uuid primary key default gen_random_uuid(),
  platform public.platform not null,
  category text not null
    constraint account_pricing_rules_category check (
      category in ('shop_full', 'shop_pilot', 'tiktok_monetized', 'tiktok', 'instagram', 'youtube', 'facebook')
    ),
  min_followers integer not null constraint account_pricing_rules_min_followers check (min_followers between 0 and 1000000000),
  price_cents integer not null constraint account_pricing_rules_price check (price_cents > 0 and price_cents <= 100000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Os tipos do TikTok são da rede TikTok; os outros têm o nome da própria rede.
  constraint account_pricing_rules_platform_category check (
    (platform = 'tiktok' and category in ('shop_full', 'shop_pilot', 'tiktok_monetized', 'tiktok'))
    or (platform <> 'tiktok' and category = platform::text)
  ),
  -- Duas faixas iguais deixariam a sugestão ambígua.
  constraint account_pricing_rules_unique_tier unique (category, min_followers)
);

create trigger account_pricing_rules_touch before update on public.account_pricing_rules
  for each row execute function public.touch_updated_at();

alter table public.account_pricing_rules enable row level security;

create policy "accounts staff read pricing rules" on public.account_pricing_rules
  for select to authenticated using ((select public.has_permission('accounts')));

create policy "accounts staff insert pricing rules" on public.account_pricing_rules
  for insert to authenticated with check ((select public.has_permission('accounts')));

create policy "accounts staff update pricing rules" on public.account_pricing_rules
  for update to authenticated
  using ((select public.has_permission('accounts'))) with check ((select public.has_permission('accounts')));

create policy "accounts staff delete pricing rules" on public.account_pricing_rules
  for delete to authenticated using ((select public.has_permission('accounts')));

revoke all on public.account_pricing_rules from anon, authenticated;
grant select, delete on public.account_pricing_rules to authenticated;
grant insert (platform, category, min_followers, price_cents, active),
  update (platform, category, min_followers, price_cents, active)
  on public.account_pricing_rules to authenticated;
