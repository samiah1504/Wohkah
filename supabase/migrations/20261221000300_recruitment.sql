-- =============================================================================
-- Phase 3: recruitment (Growth plan and above).
--
-- Job openings each have a public application link. People apply through
-- WOHKAH's server only: submit_application() is callable by the service role
-- alone, after the server has rate-limited the request and stored the CV in
-- a private bucket through a signed upload. Managers can also add applicants
-- by hand.
--
-- Applicants move through stages (new, screening, interview, offer, hired,
-- rejected, withdrawn). Interviews name interviewers from the business's
-- members; an interviewer sees that applicant and records feedback even
-- without the recruitment permission. Hiring creates a staff record.
--
-- Permission: recruitment.manage (Owner). Plan feature: recruitment.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Plan feature and permission
-- ---------------------------------------------------------------------------
insert into public.features (key, kind, description) values
  ('recruitment', 'boolean', 'Plan feature: job openings, applicants and interviews');

insert into public.plan_features (plan_id, feature_key, enabled, limit_value)
select p.id, 'recruitment', p.code in ('growth', 'business', 'scale'), null
from public.subscription_plans p;

insert into public.permissions (key, module, description, is_sensitive, sort_order) values
  ('recruitment.manage', 'recruitment', 'Post job openings, see applicants and their CVs, and hire', true, 400);

insert into public.role_templates (system_key, permission_key) values ('owner', 'recruitment.manage');

insert into public.role_permissions (company_id, role_id, permission_key)
select r.company_id, r.id, 'recruitment.manage'
from public.roles r
where r.system_key = 'owner'
on conflict do nothing;

create type public.applicant_stage as enum (
  'new', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'
);

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.job_openings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  branch_id uuid,
  employment_type public.employment_type not null default 'full_time',
  location text check (location is null or char_length(location) <= 120),
  description text not null default '' check (char_length(description) <= 20000),
  salary_text text check (salary_text is null or char_length(salary_text) <= 120),
  closing_date date,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  -- The public application link: /apply/<token>. Unguessable; changed by re-opening.
  public_token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  ask_cover_letter boolean not null default true,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  opened_at timestamptz,
  unique (company_id, id),
  foreign key (company_id, branch_id) references public.branches (company_id, id)
);
create index job_openings_company_idx on public.job_openings (company_id, status, created_at desc);

create table public.applicants (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  opening_id uuid not null,
  first_name text not null check (char_length(trim(first_name)) between 1 and 60),
  last_name text not null check (char_length(trim(last_name)) between 1 and 60),
  email extensions.citext check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 32),
  cover_letter text check (cover_letter is null or char_length(cover_letter) <= 6000),
  cv_path text,
  cv_name text check (cv_name is null or char_length(cv_name) <= 150),
  source text not null check (source in ('link', 'manual')),
  stage public.applicant_stage not null default 'new',
  rating smallint check (rating is null or rating between 1 and 5),
  consent_at timestamptz,
  employee_id uuid,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, opening_id) references public.job_openings (company_id, id) on delete cascade,
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  check (cv_path is null or cv_path like company_id::text || '/' || opening_id::text || '/%'),
  check (source = 'manual' or consent_at is not null)
);
create index applicants_opening_idx on public.applicants (company_id, opening_id, stage);
-- One application per email address per opening.
create unique index applicants_one_per_email on public.applicants (opening_id, email) where email is not null;

create table public.applicant_events (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  applicant_id uuid not null,
  event text not null check (event in (
    'applied', 'added', 'stage_changed', 'note', 'interview_scheduled', 'interview_cancelled',
    'feedback', 'hired', 'rated'
  )),
  details jsonb not null default '{}'::jsonb,
  actor_user_id uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (company_id, applicant_id) references public.applicants (company_id, id) on delete cascade
);
create index applicant_events_idx on public.applicant_events (applicant_id, created_at);

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  applicant_id uuid not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 30 check (duration_minutes between 5 and 480),
  location text check (location is null or char_length(location) <= 300),
  interviewer_member_ids uuid[] not null default '{}' check (cardinality(interviewer_member_ids) <= 10),
  status text not null default 'scheduled' check (status in ('scheduled', 'done', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, applicant_id) references public.applicants (company_id, id) on delete cascade
);
create index interviews_applicant_idx on public.interviews (applicant_id, scheduled_at);
create index interviews_company_idx on public.interviews (company_id, scheduled_at);

create table public.interview_feedback (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  interview_id uuid not null,
  applicant_id uuid not null,
  member_id uuid not null,
  recommendation text not null check (recommendation in ('strong_yes', 'yes', 'no', 'strong_no')),
  rating smallint check (rating is null or rating between 1 and 5),
  notes text check (notes is null or char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (interview_id, member_id),
  foreign key (company_id, interview_id) references public.interviews (company_id, id) on delete cascade,
  foreign key (company_id, applicant_id) references public.applicants (company_id, id) on delete cascade,
  foreign key (company_id, member_id) references public.company_members (company_id, id)
);

-- ---------------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------------
-- The signed-in member is an interviewer for this applicant.
create function app.is_interviewer(p_company uuid, p_applicant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.interviews i
    where i.company_id = p_company and i.applicant_id = p_applicant and i.status <> 'cancelled'
      and app.member_id_for(p_company) = any (i.interviewer_member_ids)
  );
$$;
revoke all on function app.is_interviewer(uuid, uuid) from public, anon;
grant execute on function app.is_interviewer(uuid, uuid) to authenticated, service_role;

create function app.can_see_applicant(p_company uuid, p_applicant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.has_company_permission(p_company, 'recruitment.manage')
      or app.is_interviewer(p_company, p_applicant);
$$;
revoke all on function app.can_see_applicant(uuid, uuid) from public, anon;
grant execute on function app.can_see_applicant(uuid, uuid) to authenticated, service_role;

-- Tell everyone who manages recruitment (in-app notification, deduplicated).
create function app.notify_recruiters(p_company uuid, p_title text, p_body text, p_link text, p_dedupe text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select distinct p_company, m.user_id, 'recruitment', p_title, p_body, p_link, p_dedupe
  from public.company_members m
  join public.member_roles mr on mr.member_id = m.id and mr.scope_type = 'company'
  join public.role_permissions rp on rp.role_id = mr.role_id and rp.permission_key = 'recruitment.manage'
  where m.company_id = p_company and m.status = 'active'
  on conflict (user_id, dedupe_key) do nothing;
$$;
revoke all on function app.notify_recruiters(uuid, text, text, text, text) from public, anon, authenticated;

-- Stage changes and hires are recorded; stage can't be changed directly once hired.
create function app.applicants_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.applicant_events (company_id, applicant_id, event, details)
    values (new.company_id, new.id, case new.source when 'link' then 'applied' else 'added' end, '{}'::jsonb);
    return new;
  end if;
  if new.stage is distinct from old.stage then
    if old.stage = 'hired' then
      raise exception 'applicant_already_hired' using errcode = '22023';
    end if;
    if new.stage = 'hired' and new.employee_id is null then
      raise exception 'Use Hire to hire an applicant' using errcode = '22023';
    end if;
    insert into public.applicant_events (company_id, applicant_id, event, details)
    values (new.company_id, new.id, 'stage_changed', jsonb_build_object('from', old.stage, 'to', new.stage));
  end if;
  if new.rating is distinct from old.rating then
    insert into public.applicant_events (company_id, applicant_id, event, details)
    values (new.company_id, new.id, 'rated', jsonb_build_object('rating', new.rating));
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger applicants_history_insert after insert on public.applicants
  for each row execute function app.applicants_history();
create trigger applicants_history_update before update on public.applicants
  for each row execute function app.applicants_history();

create function app.job_openings_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status <> 'open') then
    new.opened_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger job_openings_guard before insert or update on public.job_openings
  for each row execute function app.job_openings_guard();

-- ---------------------------------------------------------------------------
-- 4. The public application link
-- ---------------------------------------------------------------------------
-- What an applicant sees. Only open, unexpired openings of businesses on a plan with recruitment.
create function public.public_job_opening(p_token text)
returns table (
  id uuid, company_id uuid, company_name text, title text, employment_type public.employment_type,
  location text, description text, salary_text text, closing_date date, ask_cover_letter boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.company_id, c.name, o.title, o.employment_type, o.location, o.description,
         o.salary_text, o.closing_date, o.ask_cover_letter
  from public.job_openings o
  join public.companies c on c.id = o.company_id
  where o.public_token = p_token
    and o.status = 'open'
    and (o.closing_date is null or o.closing_date >= (now() at time zone coalesce(c.timezone, 'Africa/Lagos'))::date)
    and app.company_has_feature(o.company_id, 'recruitment');
$$;
revoke all on function public.public_job_opening(text) from public, anon, authenticated;
grant execute on function public.public_job_opening(text) to service_role;

-- Called by WOHKAH's server (service role) after rate limiting. Returns the applicant id.
create function public.submit_application(
  p_token text, p_first_name text, p_last_name text, p_email text, p_phone text,
  p_cover_letter text, p_cv_path text, p_cv_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_id uuid;
begin
  select * into v from public.public_job_opening(p_token);
  if v.id is null then
    raise exception 'opening_closed' using errcode = '22023';
  end if;
  if p_cv_path is not null then
    if p_cv_path not like v.company_id::text || '/' || v.id::text || '/%' then
      raise exception 'cv_not_found' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'applicant-cvs' and o.name = p_cv_path) then
      raise exception 'cv_not_found' using errcode = '22023';
    end if;
  end if;
  if exists (select 1 from public.applicants a where a.opening_id = v.id and lower(a.email::text) = lower(trim(p_email))) then
    raise exception 'already_applied' using errcode = '23505';
  end if;
  insert into public.applicants (company_id, opening_id, first_name, last_name, email, phone,
                                 cover_letter, cv_path, cv_name, source, consent_at, created_by)
  values (v.company_id, v.id, trim(p_first_name), trim(p_last_name), lower(trim(p_email)),
          nullif(trim(p_phone), ''), nullif(trim(coalesce(p_cover_letter, '')), ''),
          p_cv_path, p_cv_name, 'link', now(), null)
  returning id into v_id;
  perform app.notify_recruiters(
    v.company_id, 'New applicant: ' || v.title,
    trim(p_first_name) || ' ' || trim(p_last_name) || ' applied for ' || v.title || '.',
    '/w/' || (select slug from public.companies where id = v.company_id) || '/hiring/applicants/' || v_id,
    'applicant:' || v_id);
  return v_id;
end;
$$;
revoke all on function public.submit_application(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_application(text, text, text, text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Actions (RPC)
-- ---------------------------------------------------------------------------
-- Schedule an interview. Interviewers must be active members of the business.
create function public.schedule_interview(
  p_applicant uuid, p_at timestamptz, p_duration int, p_location text, p_interviewers uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.applicants;
  v_id uuid;
begin
  select * into v from public.applicants where id = p_applicant;
  if v.id is null or not app.has_company_permission(v.company_id, 'recruitment.manage') then
    raise exception 'You don''t have access to this applicant' using errcode = '42501';
  end if;
  if v.stage in ('hired', 'rejected', 'withdrawn') then
    raise exception 'applicant_closed' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_interviewers, '{}')) x
    where not exists (select 1 from public.company_members m
                      where m.id = x and m.company_id = v.company_id and m.status = 'active')
  ) then
    raise exception 'interviewer_not_found' using errcode = '22023';
  end if;
  insert into public.interviews (company_id, applicant_id, scheduled_at, duration_minutes, location,
                                 interviewer_member_ids)
  values (v.company_id, v.id, p_at, coalesce(p_duration, 30), nullif(trim(coalesce(p_location, '')), ''),
          (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_interviewers, '{}')) x))
  returning id into v_id;
  insert into public.applicant_events (company_id, applicant_id, event, details)
  values (v.company_id, v.id, 'interview_scheduled', jsonb_build_object('at', p_at));
  if v.stage in ('new', 'screening') then
    update public.applicants set stage = 'interview' where id = v.id;
  end if;
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select v.company_id, m.user_id, 'interview', 'Interview: ' || v.first_name || ' ' || v.last_name,
         'You''re interviewing ' || v.first_name || ' ' || v.last_name || '.',
         '/w/' || (select slug from public.companies where id = v.company_id) || '/hiring/applicants/' || v.id,
         'interview:' || v_id
  from public.company_members m
  where m.company_id = v.company_id and m.id = any (
    select unnest(interviewer_member_ids) from public.interviews where id = v_id)
  on conflict (user_id, dedupe_key) do nothing;
  return v_id;
end;
$$;

-- An interviewer (or a recruiter who sat in) records their view. One per person per interview.
create function public.record_interview_feedback(
  p_interview uuid, p_recommendation text, p_rating int, p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.interviews;
  v_member uuid;
begin
  select * into v from public.interviews where id = p_interview;
  if v.id is null then
    raise exception 'You don''t have access to this applicant' using errcode = '42501';
  end if;
  v_member := app.member_id_for(v.company_id);
  if v_member is null or not (
    v_member = any (v.interviewer_member_ids)
    or app.has_company_permission(v.company_id, 'recruitment.manage')
  ) then
    raise exception 'You don''t have access to this applicant' using errcode = '42501';
  end if;
  if v.status = 'cancelled' then
    raise exception 'interview_cancelled' using errcode = '22023';
  end if;
  insert into public.interview_feedback (company_id, interview_id, applicant_id, member_id,
                                         recommendation, rating, notes)
  values (v.company_id, v.id, v.applicant_id, v_member, p_recommendation, p_rating,
          nullif(left(trim(coalesce(p_notes, '')), 4000), ''))
  on conflict (interview_id, member_id) do update
    set recommendation = excluded.recommendation, rating = excluded.rating,
        notes = excluded.notes, updated_at = now();
  insert into public.applicant_events (company_id, applicant_id, event, details)
  values (v.company_id, v.applicant_id, 'feedback', jsonb_build_object('recommendation', p_recommendation));
  update public.interviews set status = 'done' where id = v.id and status = 'scheduled' and scheduled_at < now();
end;
$$;

create function public.cancel_interview(p_interview uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.interviews;
begin
  select * into v from public.interviews where id = p_interview;
  if v.id is null or not app.has_company_permission(v.company_id, 'recruitment.manage') then
    raise exception 'You don''t have access to this applicant' using errcode = '42501';
  end if;
  update public.interviews set status = 'cancelled' where id = v.id;
  insert into public.applicant_events (company_id, applicant_id, event, details)
  values (v.company_id, v.applicant_id, 'interview_cancelled', jsonb_build_object('at', v.scheduled_at));
end;
$$;

-- Hire: creates the staff record (counts toward the subscription like any new staff member).
create function public.hire_applicant(p_applicant uuid, p_start_date date, p_job_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.applicants;
  v_open public.job_openings;
  v_emp uuid;
begin
  select * into v from public.applicants where id = p_applicant for update;
  if v.id is null or not app.has_company_permission(v.company_id, 'recruitment.manage') then
    raise exception 'You don''t have access to this applicant' using errcode = '42501';
  end if;
  select * into v_open from public.job_openings where id = v.opening_id;
  if not app.has_permission_for(v.company_id, 'staff.manage', v_open.branch_id) then
    raise exception 'You don''t have access to this staff record' using errcode = '42501';
  end if;
  if not app.company_has_feature(v.company_id, 'recruitment') then
    raise exception 'feature_not_in_plan:recruitment' using errcode = 'P0001';
  end if;
  if v.stage = 'hired' then
    raise exception 'applicant_already_hired' using errcode = '22023';
  end if;
  insert into public.employees (company_id, first_name, last_name, full_name, email, phone, job_title,
                                branch_id, employment_type, start_date, status)
  values (v.company_id, v.first_name, v.last_name, v.first_name || ' ' || v.last_name, v.email, v.phone,
          coalesce(nullif(trim(coalesce(p_job_title, '')), ''), v_open.title),
          v_open.branch_id, v_open.employment_type, p_start_date, 'onboarding')
  returning id into v_emp;
  update public.applicants set employee_id = v_emp, stage = 'hired' where id = v.id;
  insert into public.applicant_events (company_id, applicant_id, event, details)
  values (v.company_id, v.id, 'hired', jsonb_build_object('employee_id', v_emp));
  return v_emp;
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.schedule_interview(uuid, timestamptz, int, text, uuid[])',
    'public.record_interview_feedback(uuid, text, int, text)',
    'public.cancel_interview(uuid)',
    'public.hire_applicant(uuid, date, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Storage: CVs in a private bucket, {company}/{opening}/{file}
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('applicant-cvs', 'applicant-cvs', false, 5242880, array[
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg', 'image/png'])
    on conflict (id) do nothing;

    -- Applicants upload through a signed URL made by the server. Recruiters can upload when adding by hand.
    execute $p$
      create policy applicant_cvs_insert on storage.objects for insert to authenticated
      with check (
        bucket_id = 'applicant-cvs'
        and app.has_company_permission(((storage.foldername(name))[1])::uuid, 'recruitment.manage')
        and app.company_has_feature(((storage.foldername(name))[1])::uuid, 'recruitment')
      )
    $p$;
    execute $p$
      create policy applicant_cvs_select on storage.objects for select to authenticated
      using (
        bucket_id = 'applicant-cvs'
        and exists (
          select 1 from public.applicants a
          where a.cv_path = storage.objects.name
            and app.can_see_applicant(a.company_id, a.id)
        )
      )
    $p$;
    execute $p$
      create policy applicant_cvs_delete on storage.objects for delete to authenticated
      using (
        bucket_id = 'applicant-cvs'
        and app.has_company_permission(((storage.foldername(name))[1])::uuid, 'recruitment.manage')
      )
    $p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Row security and privileges
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['job_openings', 'applicants', 'applicant_events', 'interviews', 'interview_feedback'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
  foreach t in array array['job_openings', 'applicants', 'interviews', 'interview_feedback'] loop
    execute format('create trigger prevent_company_change before update on public.%I
                    for each row execute function app.prevent_company_change()', t);
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;

-- Openings: recruiters only (the public sees them through public_job_opening()).
grant select on public.job_openings to authenticated;
grant insert (company_id, title, branch_id, employment_type, location, description, salary_text,
              closing_date, status, ask_cover_letter) on public.job_openings to authenticated;
grant update (title, branch_id, employment_type, location, description, salary_text, closing_date,
              status, ask_cover_letter) on public.job_openings to authenticated;
create policy job_openings_select on public.job_openings for select to authenticated
  using (app.has_company_permission(company_id, 'recruitment.manage')
         or exists (select 1 from public.applicants a
                    where a.opening_id = job_openings.id and app.is_interviewer(a.company_id, a.id)));
create policy job_openings_insert on public.job_openings for insert to authenticated
  with check (app.has_company_permission(company_id, 'recruitment.manage')
              and app.company_has_feature(company_id, 'recruitment'));
create policy job_openings_update on public.job_openings for update to authenticated
  using (app.has_company_permission(company_id, 'recruitment.manage'))
  with check (app.has_company_permission(company_id, 'recruitment.manage')
              and (status <> 'open' or app.company_has_feature(company_id, 'recruitment')));

-- Applicants: recruiters, and interviewers for the people they interview.
grant select, delete on public.applicants to authenticated;
grant insert (company_id, opening_id, first_name, last_name, email, phone, cover_letter, cv_path, cv_name,
              source) on public.applicants to authenticated;
grant update (first_name, last_name, email, phone, stage, rating) on public.applicants to authenticated;
create policy applicants_select on public.applicants for select to authenticated
  using (app.can_see_applicant(company_id, id));
create policy applicants_insert on public.applicants for insert to authenticated
  with check (source = 'manual'
              and app.has_company_permission(company_id, 'recruitment.manage')
              and app.company_has_feature(company_id, 'recruitment'));
create policy applicants_update on public.applicants for update to authenticated
  using (app.has_company_permission(company_id, 'recruitment.manage'))
  with check (app.has_company_permission(company_id, 'recruitment.manage'));
-- Deleting removes an applicant's details on request (the CV file is removed by the app).
create policy applicants_delete on public.applicants for delete to authenticated
  using (app.has_company_permission(company_id, 'recruitment.manage') and stage <> 'hired');

grant select on public.applicant_events to authenticated;
grant insert (company_id, applicant_id, event, details) on public.applicant_events to authenticated;
create policy applicant_events_select on public.applicant_events for select to authenticated
  using (app.can_see_applicant(company_id, applicant_id));
-- Recruiters add notes; every other event is written by the database.
create policy applicant_events_insert_note on public.applicant_events for insert to authenticated
  with check (event = 'note'
              and app.has_company_permission(company_id, 'recruitment.manage')
              and jsonb_typeof(details->'text') = 'string'
              and char_length(details->>'text') between 1 and 2000);

grant select on public.interviews to authenticated;
create policy interviews_select on public.interviews for select to authenticated
  using (app.can_see_applicant(company_id, applicant_id));

grant select on public.interview_feedback to authenticated;
create policy interview_feedback_select on public.interview_feedback for select to authenticated
  using (app.has_company_permission(company_id, 'recruitment.manage')
         or member_id = app.member_id_for(company_id));
