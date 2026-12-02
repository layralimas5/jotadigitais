-- Card de confirmação de conta monetizada sem TikTok Shop mais curto (pedido do Jota, 02/12).
-- Troca só os textos que ainda estão iguais ao padrão antigo; o que o Jota já editou fica como está.
with old_copy(key, old_value, new_value) as (
  values
    ('monetizedTitle', 'Confira antes de pagar: é uma conta monetizada, sem TikTok Shop', 'Essa conta não tem TikTok Shop'),
    ('monetizedNotice', 'Conta monetizada é a que já recebe dinheiro do TikTok pelas visualizações dos vídeos (Programa de Recompensas para Criadores). Ela não tem o TikTok Shop: não dá para vender produtos como afiliada por ela. Se você quer vender produtos no TikTok, escolha uma conta com TikTok Shop.', 'Ela recebe do TikTok pelas visualizações, mas não vende produtos.'),
    ('monetizedConfirm', 'Entendi, quero a conta monetizada', 'Entendi, quero essa'),
    ('monetizedShopButton', 'Quero uma conta com TikTok Shop', 'Ver contas com Shop')
),
changes as (
  select coalesce(jsonb_object_agg(o.key, to_jsonb(o.new_value)), '{}'::jsonb) as patch
  from public.site_content s
  join old_copy o on s.content -> 'checkoutPage' ->> o.key = o.old_value
  where s.id = true
)
update public.site_content s
set content = jsonb_set(s.content, '{checkoutPage}', (s.content -> 'checkoutPage') || c.patch)
from changes c
where s.id = true and c.patch <> '{}'::jsonb;
