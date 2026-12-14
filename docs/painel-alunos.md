# Área do aluno

Chamado "painel de aluno" (16/11). O Jota monta o curso no painel (aba **Alunos**) e libera cada aluno; o aluno
entra em `/aluno` com login próprio, separado do painel da loja e do painel do afiliado.

## Entrega 1 (30/11)

Migration `supabase/migrations/20270109120000_student_area.sql` e Edge Function `supabase/functions/students`.

**Painel do Jota (`/admin/alunos`):**

- **Alunos:** lista com situação (ativo, bloqueado, vencido), prazo, último acesso e progresso; busca e filtro;
  liberar aluno (nome, e-mail, WhatsApp, prazo vitalício ou em dias); bloquear e desbloquear, prorrogar, tornar
  vitalício, senha nova, editar e remover; exportar planilha (CSV para Excel).
- **Conteúdo:** módulos e aulas em ordem (subir e descer), esconder, aula de amostra, liberação numa data e/ou
  N dias depois da liberação do aluno, link do vídeo (YouTube não listado, Vimeo, Google Drive, Panda ou arquivo
  .mp4) e materiais por aula (PDF ou link).
- **Mural:** recados para os alunos, com "fixar no topo".
- **Configurações:** nome da área, boas-vindas, prazo padrão e os links de login e das aulas grátis.
- **Dashboard:** cartão com alunos ativos, quem entrou na semana e a média de conclusão.

**Área do aluno (`/aluno`):** login, "esqueci a senha" (`/aluno/nova-senha`), boas-vindas, progresso geral e por
módulo, "continuar de onde parou", busca, destaque de aula nova (7 dias), mural, aula com player, materiais,
marcar como assistida, anterior e próxima, Configurações com troca de senha (`/aluno/configuracoes`; o antigo
`/aluno/perfil` redireciona), e aulas grátis em `/aluno/amostras` (página pública, sem a casca do aluno).
Mesma casca do painel da loja e do afiliado: menu lateral em grupos (Início; Conta › Configurações) que encolhe,
rodapé com "Falar com a loja" e "Ver a loja", topo com onde você está e o ícone da conta (nome, e-mail, prazo do
acesso, Configurações e Sair; no "Ver como aluno", Sair vira "Voltar aos alunos"), e no celular a barra de baixo.
Instala no celular como aplicativo (manifesto próprio, abre direto em `/aluno`).

### Como o acesso chega no aluno

Liberar cria o login com uma **senha provisória** (a Edge Function usa a chave de serviço). O painel mostra o
e-mail e a senha uma vez só, com o botão **Enviar pelo WhatsApp** (mensagem pronta com o link de login). O aluno
troca a senha em Configurações. "Senha nova" gera outra provisória para reenviar. Se o e-mail já tem login no site (um
afiliado, por exemplo), ele entra com a senha que já usa. E-mail da equipe da loja não vira aluno.

### Regras de segurança (iguais no banco)

- Aluno não lê tabela nenhuma direto: tudo passa por `student_me`, `student_course`, `student_lesson` e
  `student_mark_lesson`, que conferem o acesso (ativo e dentro do prazo).
- Aula trancada (data ou dias) chega sem o link do vídeo; aula ou módulo escondido não abre nem pelo id.
- PDFs ficam no bucket privado `course-materials`; o aluno com acesso abre por link assinado de 1 hora.
- Só a Edge Function cria aluno. O painel muda nome, WhatsApp, anotação, situação e prazo, nunca a data de
  liberação (é dela que contam as aulas "N dias depois").
- Testes: `npm run db:test:students` (58 verificações em PGlite, inclusive o "Ver como aluno" igual ao banco).

### Ver como aluno (só a desenvolvedora)

Em **Alunos**, a janela de cada aluno tem o botão **Ver como aluno** (`/admin/ver-aluno/:userId`), visível só no
painel da desenvolvedora (o do Jota não muda, nem quando ela está "vendo como o Jota"). Abre a área do aluno como ele
vê: boas-vindas, módulos e aulas com a mesma liberação (data, dias depois da liberação dele, escondidas, acesso
vencido ou bloqueado), o progresso dele, a aula com vídeo e materiais e as Configurações. Faixa no topo "Vendo como … — só
leitura" com a volta para Alunos.

- **Só leitura:** nada grava em nome do aluno. Marcar aula, trocar senha e sair ficam no lugar de um aviso; abrir
  uma aula não registra "parou aqui" nem último acesso. A porta (`PreviewStudentPortalService`) recusa qualquer
  gravação.
- **Dados mascarados** como no Ver como do afiliado: e-mail e WhatsApp parciais; o nome aparece.
- **Sem migration:** a desenvolvedora já lê curso, alunos, progresso e PDFs pelas políticas do painel (`is_admin`).
  A visão do aluno é montada no navegador pelas regras de `src/domain/course.ts` (`studentCourseOf`,
  `studentLessonOf`, `lessonReleaseAt`), as mesmas do modo demonstração; o teste do banco confere que elas dão o
  mesmo resultado que `student_course`, `student_lesson` e `student_me`. Mudou uma regra no SQL, muda no domínio.

### Limites conhecidos

- O link do vídeo é do provedor: um vídeo "não listado" no YouTube abre para quem tiver o link. Para proteção
  maior, usar Vimeo com domínio restrito ou Panda.
- "Esqueci a senha" usa o e-mail do Supabase. Sem SMTP próprio configurado, o Supabase limita o envio; o caminho
  garantido é o Jota gerar senha nova e mandar pelo WhatsApp.

### Para ligar em produção

1. SQL Editor: colar a migration `20270109120000_student_area.sql` e registrar a versão em
   `supabase_migrations.schema_migrations`. Precisa entrar **antes** do push: a aba Alunos e o Dashboard leem as
   tabelas novas.
2. Publicar a função: `npx supabase functions deploy students`.
3. Em Authentication > URL Configuration, liberar `https://jotadigitais.com.br/aluno/nova-senha` como redirect.
4. Push da main (Netlify publica).

## Entrega 2 (a combinar)

- **Liberação automática no pagamento:** falta definir qual compra dá acesso ao curso (toda compra de conta, um
  produto "curso" vendido à parte ou um tipo de conta específico). Com isso, o pedido pago cria o aluno sozinho
  (`students.source = 'order'`).
- **Envio automático do login** por e-mail (precisa de SMTP próprio no Supabase ou de um serviço de e-mail) e pelo
  WhatsApp (quando o número oficial estiver ligado).
