-- PREGUNTAS EN VIVO · Pegar completo en Supabase > SQL Editor > Run (una sola vez)

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  title text not null check (char_length(title) between 1 and 120),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  moderated boolean not null default true,
  active_question_id uuid,
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 300),
  type text not null check (type in ('abierta','opcion')),
  options jsonb not null default '[]',
  is_open boolean not null default true,
  show_results boolean not null default false,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(options) = 'array'),
  check (type = 'abierta' or jsonb_array_length(options) between 2 and 8)
);
alter table public.rooms add foreign key (active_question_id)
  references public.questions(id) on delete set null;

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  device uuid not null,          -- número al azar del navegador; el orador no puede leerlo
  text text check (char_length(text) between 1 and 300),
  option_idx int,
  status text not null default 'visible' check (status in ('pendiente','visible','oculta')),
  created_at timestamptz not null default now(),
  unique (question_id, device)
);
create index on public.questions(room_id);

-- Seguridad: cada orador solo ve y cambia lo suyo; el público no toca las tablas
alter table public.rooms enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;

revoke all on public.rooms, public.questions, public.answers from anon, authenticated;
grant select, insert, update, delete on public.rooms, public.questions to authenticated;
grant select (id, question_id, text, option_idx, status, created_at) on public.answers to authenticated;
grant update (status), delete on public.answers to authenticated;

create policy rooms_owner on public.rooms for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy questions_owner on public.questions for all to authenticated
  using (exists (select 1 from public.rooms r where r.id = room_id and r.owner = auth.uid()))
  with check (exists (select 1 from public.rooms r where r.id = room_id and r.owner = auth.uid()));
create policy answers_owner on public.answers for all to authenticated
  using (exists (select 1 from public.questions q join public.rooms r on r.id = q.room_id
                 where q.id = question_id and r.owner = auth.uid()));

-- Cantidad de respuestas por pregunta (respeta los permisos del orador)
create function public.room_counts(p_room uuid)
returns table (question_id uuid, total bigint, pending bigint)
language sql stable security invoker set search_path = '' as $$
  select a.question_id, count(*), count(*) filter (where a.status = 'pendiente')
  from public.answers a join public.questions q on q.id = a.question_id
  where q.room_id = p_room group by a.question_id
$$;

-- Lo único que el público puede leer: la pregunta activa de una sala
create function public.get_room(p_code text, p_device uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', r.title, 'question',
    case when q.id is null then null else jsonb_build_object(
      'id', q.id, 'text', q.text, 'type', q.type, 'options', q.options,
      'is_open', q.is_open, 'show_results', q.show_results,
      'answered', exists (select 1 from public.answers a where a.question_id = q.id and a.device = p_device),
      'results', case
        when not q.show_results then null
        when q.type = 'opcion' then (
          select jsonb_agg((select count(*) from public.answers a where a.question_id = q.id and a.option_idx = i) order by i)
          from generate_series(0, jsonb_array_length(q.options) - 1) i)
        else coalesce((
          select jsonb_agg(x.text order by x.created_at desc) from (
            select a.text, a.created_at from public.answers a
            where a.question_id = q.id and a.status = 'visible'
            order by a.created_at desc limit 100) x), '[]'::jsonb)
      end) end)
  from public.rooms r
  left join public.questions q on q.id = r.active_question_id and q.room_id = r.id
  where r.code = upper(p_code)
$$;

-- Lo único que el público puede escribir: una respuesta a la pregunta activa
create function public.submit_answer(p_question uuid, p_device uuid, p_text text, p_option int)
returns text language plpgsql security definer set search_path = '' as $$
declare q record; v_text text := nullif(btrim(p_text), '');
begin
  select qq.*, r.moderated into q from public.questions qq
    join public.rooms r on r.id = qq.room_id and r.active_question_id = qq.id
    where qq.id = p_question;
  if not found or not q.is_open then return 'cerrada'; end if;
  if p_device is null then return 'invalida'; end if;
  if (select count(*) from public.answers a where a.question_id = p_question) >= 1000 then return 'llena'; end if;
  if q.type = 'opcion' then
    if p_option is null or p_option < 0 or p_option >= jsonb_array_length(q.options) then return 'invalida'; end if;
    insert into public.answers(question_id, device, option_idx) values (p_question, p_device, p_option)
      on conflict do nothing;
  else
    if v_text is null or char_length(v_text) > 300 then return 'invalida'; end if;
    insert into public.answers(question_id, device, text, status)
      values (p_question, p_device, v_text, case when q.moderated then 'pendiente' else 'visible' end)
      on conflict do nothing;
  end if;
  if not found then return 'repetida'; end if;
  return 'ok';
end $$;

revoke execute on function public.room_counts(uuid), public.get_room(text, uuid),
  public.submit_answer(uuid, uuid, text, int) from public, anon, authenticated;
grant execute on function public.room_counts(uuid) to authenticated;
grant execute on function public.get_room(text, uuid), public.submit_answer(uuid, uuid, text, int) to anon, authenticated;
