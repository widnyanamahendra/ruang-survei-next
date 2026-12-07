create extension if not exists pgcrypto;

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  status text not null default 'Draft' check (status in ('Aktif', 'Draft', 'Ditutup')),
  share_results boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'array'),
  submitted_at timestamptz not null default now()
);

create index if not exists surveys_owner_id_idx on public.surveys(owner_id);
create index if not exists surveys_active_created_idx on public.surveys(status, created_at desc);
create index if not exists survey_responses_survey_id_idx on public.survey_responses(survey_id);

alter table public.surveys enable row level security;
alter table public.survey_responses enable row level security;

grant select, insert, update, delete on public.surveys to authenticated;
grant select on public.surveys to anon;
grant select, insert on public.survey_responses to authenticated;
grant insert on public.survey_responses to anon;

drop policy if exists "Owners manage their surveys" on public.surveys;
create policy "Owners manage their surveys"
  on public.surveys for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Anyone can read active surveys" on public.surveys;
drop policy if exists "Anyone can read active surveys and shared result metadata" on public.surveys;
create policy "Anyone can read active surveys and shared result metadata"
  on public.surveys for select to anon, authenticated
  using (status = 'Aktif' or (status = 'Ditutup' and share_results = true));

drop policy if exists "Survey owners can read responses" on public.survey_responses;
create policy "Survey owners can read responses"
  on public.survey_responses for select to authenticated
  using (exists (
    select 1 from public.surveys s
    where s.id = survey_responses.survey_id and s.owner_id = (select auth.uid())
  ));

drop policy if exists "Anyone can submit to active surveys" on public.survey_responses;
create policy "Anyone can submit to active surveys"
  on public.survey_responses for insert to anon, authenticated
  with check (exists (
    select 1 from public.surveys s
    where s.id = survey_responses.survey_id and s.status = 'Aktif'
  ));

create or replace function public.get_public_survey_results(p_survey_id uuid)
returns table(question_index integer, answer text, answer_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select (q.ordinality - 1)::integer,
         answer.value #>> '{}',
         count(*)::bigint
  from public.surveys s
  cross join lateral jsonb_array_elements(s.questions) with ordinality as q(question, ordinality)
  join public.survey_responses r on r.survey_id = s.id
  cross join lateral jsonb_array_elements(r.answers) with ordinality as answer(value, ordinality)
  where s.id = p_survey_id
    and s.share_results = true
    and s.status in ('Aktif', 'Ditutup')
    and (q.question ->> 'type') <> 'Jawaban singkat'
    and answer.ordinality = q.ordinality
  group by q.ordinality, answer.value #>> '{}'
  order by q.ordinality, count(*) desc;
$$;

revoke all on function public.get_public_survey_results(uuid) from public;
grant execute on function public.get_public_survey_results(uuid) to anon, authenticated;
