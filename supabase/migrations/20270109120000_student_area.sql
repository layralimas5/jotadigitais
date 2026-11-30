-- Área do aluno: curso em módulos e aulas, alunos com login próprio, progresso, materiais e mural.
-- O Jota (admin) e a desenvolvedora administram tudo pelo painel; o aluno só enxerga pelas funções student_*,
-- que conferem o acesso (ativo e dentro do prazo) e escondem o vídeo das aulas que ainda não liberaram.
-- O login do aluno é criado pela Edge Function `students` (chave de serviço), nunca pelo navegador.

-- ---------------------------------------------------------------------------
-- Configurações (uma linha só)
-- ---------------------------------------------------------------------------

create table public.course_settings (
  id smallint primary key default 1 check (id = 1),
  title text not null default 'Área do aluno' check (char_length(btrim(title)) between 2 and 80),
  welcome_title text not null default 'Boas-vindas!' check (char_length(btrim(welcome_title)) between 2 and 120),
  welcome_message text not null default 'Aqui ficam todas as aulas. Comece pelo primeiro módulo e marque cada aula como assistida para acompanhar o seu progresso.'
    check (char_length(welcome_message) <= 4000),
  -- Nulo = acesso vitalício para quem for liberado sem prazo escolhido.
  default_access_days integer check (default_access_days between 1 and 3650),
  updated_at timestamptz not null default now()
);

insert into public.course_settings (id) values (1);

alter table public.course_settings enable row level security;

-- Título e boas-vindas aparecem também na tela de login do aluno.
create policy "course settings read" on public.course_settings for select to anon, authenticated using (true);
create policy "course settings admin" on public.course_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.course_settings from anon, authenticated;
grant select on public.course_settings to anon, authenticated;
grant update (title, welcome_title, welcome_message, default_access_days, updated_at) on public.course_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Conteúdo: módulos, aulas e materiais
-- ---------------------------------------------------------------------------

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  position integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.course_modules (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  -- Link do vídeo (YouTube, Vimeo, Google Drive ou outro player com endereço https).
  video_url text check (video_url is null or (video_url ~ '^https://' and char_length(video_url) <= 500)),
  duration_minutes integer check (duration_minutes between 1 and 1440),
  position integer not null default 0,
  hidden boolean not null default false,
  -- Aula de amostra: aberta para quem ainda não é aluno.
  is_sample boolean not null default false,
  -- Liberação: numa data, e/ou depois de N dias da liberação do aluno. As duas juntas: vale a mais tarde.
  release_at timestamptz,
  release_after_days integer check (release_after_days between 1 and 3650),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index course_lessons_module_idx on public.course_lessons (module_id, position);

create table public.course_materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.course_lessons (id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- Link: endereço https. Arquivo: caminho no bucket course-materials.
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 1000)),
  path text check (path is null or char_length(path) <= 300),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  check ((kind = 'link' and url is not null and path is null) or (kind = 'file' and path is not null and url is null))
);

create index course_materials_lesson_idx on public.course_materials (lesson_id, position);

create table public.course_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_materials enable row level security;
alter table public.course_announcements enable row level security;

create policy "course modules admin" on public.course_modules for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "course lessons admin" on public.course_lessons for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "course materials admin" on public.course_materials for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "course announcements admin" on public.course_announcements for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.course_modules, public.course_lessons, public.course_materials, public.course_announcements from anon, authenticated;
grant select, insert, update, delete on public.course_modules, public.course_lessons, public.course_materials, public.course_announcements to authenticated;

-- ---------------------------------------------------------------------------
-- Alunos e progresso
-- ---------------------------------------------------------------------------

create table public.students (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  email text not null check (char_length(email) <= 254),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\d{10,15}$'),
  status text not null default 'active' check (status in ('active', 'blocked')),
  -- Nulo = vitalício.
  access_until timestamptz,
  granted_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'order')),
  note text not null default '' check (char_length(note) <= 1000),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index students_email_idx on public.students (lower(email));

create table public.lesson_progress (
  user_id uuid not null references public.students (user_id) on delete cascade,
  lesson_id uuid not null references public.course_lessons (id) on delete cascade,
  completed_at timestamptz,
  last_viewed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);
create index lesson_progress_viewed_idx on public.lesson_progress (user_id, last_viewed_at desc);

alter table public.students enable row level security;
alter table public.lesson_progress enable row level security;

-- O aluno nasce pela Edge Function (chave de serviço). O painel lê, muda situação/prazo/dados e tira o acesso.
create policy "students admin read" on public.students for select to authenticated using ((select public.is_admin()));
create policy "students admin update" on public.students for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "students admin delete" on public.students for delete to authenticated using ((select public.is_admin()));
create policy "lesson progress admin read" on public.lesson_progress for select to authenticated using ((select public.is_admin()));

revoke all on public.students, public.lesson_progress from anon, authenticated;
grant select, delete on public.students to authenticated;
grant update (name, whatsapp, status, access_until, note) on public.students to authenticated;
grant select on public.lesson_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Regras do aluno
-- ---------------------------------------------------------------------------

-- Quem está logado é aluno com acesso valendo agora?
create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
     where s.user_id = auth.uid() and s.status = 'active' and (s.access_until is null or s.access_until > now())
  );
$$;

revoke all on function public.is_student() from public;
grant execute on function public.is_student() to anon, authenticated;

-- Quando a aula libera para um aluno liberado em `p_granted_at` (nulo = já liberada).
create or replace function public.lesson_release_at(p_release_at timestamptz, p_after_days integer, p_granted_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select nullif(greatest(
    coalesce(p_release_at, '-infinity'::timestamptz),
    coalesce(p_granted_at + make_interval(days => p_after_days), '-infinity'::timestamptz)
  ), '-infinity'::timestamptz);
$$;

-- Ficha do aluno logado (nula para quem não é aluno), com a situação do acesso.
create or replace function public.student_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', s.name,
    'email', s.email,
    'whatsapp', s.whatsapp,
    'accessUntil', s.access_until,
    'grantedAt', s.granted_at,
    'access', case
      when s.status = 'blocked' then 'blocked'
      when s.access_until is not null and s.access_until <= now() then 'expired'
      else 'active' end
  )
  from public.students s where s.user_id = auth.uid();
$$;

revoke all on function public.student_me() from public, anon;
grant execute on function public.student_me() to authenticated;

-- Curso inteiro do jeito que o aluno vê: módulos e aulas visíveis, com progresso e liberação.
-- Aula ainda trancada vem sem vídeo. Também registra o último acesso do aluno.
create or replace function public.student_course()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_result jsonb;
begin
  if not public.is_student() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_student from public.students where user_id = auth.uid();
  update public.students set last_seen_at = now() where user_id = v_student.user_id;

  select jsonb_build_object(
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'description', m.description,
        'lessons', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', l.id,
            'title', l.title,
            'description', l.description,
            'durationMinutes', l.duration_minutes,
            'releaseAt', public.lesson_release_at(l.release_at, l.release_after_days, v_student.granted_at),
            'createdAt', l.created_at,
            'completedAt', p.completed_at,
            'lastViewedAt', p.last_viewed_at,
            'materialCount', (select count(*) from public.course_materials cm where cm.lesson_id = l.id)
          ) order by l.position, l.created_at)
          from public.course_lessons l
          left join public.lesson_progress p on p.lesson_id = l.id and p.user_id = v_student.user_id
          where l.module_id = m.id and not l.hidden
        ), '[]'::jsonb)
      ) order by m.position, m.created_at)
      from public.course_modules m
      where not m.hidden
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'pinned', a.pinned, 'createdAt', a.created_at)
        order by a.pinned desc, a.created_at desc)
      from (select * from public.course_announcements order by pinned desc, created_at desc limit 30) a
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.student_course() from public, anon;
grant execute on function public.student_course() to authenticated;

-- Uma aula para assistir: vídeo e materiais, só se estiver liberada. Marca "parou aqui".
create or replace function public.student_lesson(p_lesson_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_lesson public.course_lessons;
  v_release timestamptz;
  v_progress public.lesson_progress;
begin
  if not public.is_student() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_student from public.students where user_id = auth.uid();
  select l.* into v_lesson
    from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
   where l.id = p_lesson_id and not l.hidden and not m.hidden;
  if not found then
    raise exception 'lesson_not_found' using errcode = 'P0002';
  end if;
  v_release := public.lesson_release_at(v_lesson.release_at, v_lesson.release_after_days, v_student.granted_at);
  if v_release is not null and v_release > now() then
    return jsonb_build_object('id', v_lesson.id, 'locked', true, 'releaseAt', v_release);
  end if;

  insert into public.lesson_progress (user_id, lesson_id, last_viewed_at)
  values (v_student.user_id, v_lesson.id, now())
  on conflict (user_id, lesson_id) do update set last_viewed_at = excluded.last_viewed_at
  returning * into v_progress;
  update public.students set last_seen_at = now() where user_id = v_student.user_id;

  return jsonb_build_object(
    'id', v_lesson.id,
    'locked', false,
    'moduleId', v_lesson.module_id,
    'title', v_lesson.title,
    'description', v_lesson.description,
    'videoUrl', v_lesson.video_url,
    'durationMinutes', v_lesson.duration_minutes,
    'completedAt', v_progress.completed_at,
    'materials', coalesce((
      select jsonb_agg(jsonb_build_object('id', cm.id, 'kind', cm.kind, 'title', cm.title, 'url', cm.url, 'path', cm.path)
        order by cm.position, cm.created_at)
      from public.course_materials cm where cm.lesson_id = v_lesson.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.student_lesson(uuid) from public, anon;
grant execute on function public.student_lesson(uuid) to authenticated;

-- Marcar ou desmarcar a aula como assistida (só aula liberada).
create or replace function public.student_mark_lesson(p_lesson_id uuid, p_completed boolean)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_lesson public.course_lessons;
  v_release timestamptz;
  v_completed timestamptz := case when p_completed then now() end;
begin
  if not public.is_student() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_student from public.students where user_id = auth.uid();
  select l.* into v_lesson
    from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
   where l.id = p_lesson_id and not l.hidden and not m.hidden;
  if not found then
    raise exception 'lesson_not_found' using errcode = 'P0002';
  end if;
  v_release := public.lesson_release_at(v_lesson.release_at, v_lesson.release_after_days, v_student.granted_at);
  if v_release is not null and v_release > now() then
    raise exception 'lesson_locked' using errcode = '42501';
  end if;
  insert into public.lesson_progress (user_id, lesson_id, completed_at, last_viewed_at)
  values (v_student.user_id, v_lesson.id, v_completed, now())
  on conflict (user_id, lesson_id) do update set completed_at = excluded.completed_at;
  return v_completed;
end;
$$;

revoke all on function public.student_mark_lesson(uuid, boolean) from public, anon;
grant execute on function public.student_mark_lesson(uuid, boolean) to authenticated;

-- Aulas de amostra, abertas para quem ainda não é aluno (vitrine da área do aluno).
create or replace function public.course_samples()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'moduleTitle', m.title,
    'title', l.title,
    'description', l.description,
    'videoUrl', l.video_url,
    'durationMinutes', l.duration_minutes
  ) order by m.position, m.created_at, l.position, l.created_at), '[]'::jsonb)
  from public.course_lessons l
  join public.course_modules m on m.id = l.module_id
  where l.is_sample and not l.hidden and not m.hidden;
$$;

revoke all on function public.course_samples() from public;
grant execute on function public.course_samples() to anon, authenticated;

-- A Edge Function `students` acha o login de um e-mail que já existe (aluno que também é afiliado, por exemplo).
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
$$;

revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- ---------------------------------------------------------------------------
-- Materiais em PDF (bucket privado): o painel sobe e apaga; o aluno com acesso baixa por link assinado.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-materials', 'course-materials', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "course materials files admin" on storage.objects for all to authenticated
  using (bucket_id = 'course-materials' and (select public.is_admin()))
  with check (bucket_id = 'course-materials' and (select public.is_admin()));

create policy "course materials files student" on storage.objects for select to authenticated
  using (bucket_id = 'course-materials' and (select public.is_student()));
