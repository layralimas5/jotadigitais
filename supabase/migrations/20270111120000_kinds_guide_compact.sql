-- Card "O que é cada conta de TikTok" mais curto (pedido do Jota, 03/12).
-- Troca só os textos que ainda estão iguais ao padrão antigo; o que o Jota já editou fica como está.
with old_copy(key, old_value, new_value) as (
  values
    ('guideTitle', 'Antes de escolher: o que é cada conta de TikTok', 'O que é cada conta de TikTok'),
    ('guideMonetized', 'Recebe dinheiro do TikTok pelas visualizações dos vídeos. Monetizada não quer dizer que tem TikTok Shop: confira o selo da conta.', 'Recebe do TikTok pelas visualizações. Não tem TikTok Shop.')
),
changes as (
  select coalesce(jsonb_object_agg(o.key, to_jsonb(o.new_value)), '{}'::jsonb) as patch
  from public.site_content s
  join old_copy o on s.content -> 'catalogPage' ->> o.key = o.old_value
  where s.id = true
)
update public.site_content s
set content = jsonb_set(s.content, '{catalogPage}', (s.content -> 'catalogPage') || c.patch)
from changes c
where s.id = true and c.patch <> '{}'::jsonb;
