-- =============================================================================
-- Phase 5 (part 1): leave. Every plan (feature leave_requests).
--
-- Decisions (product owner, 2026-12-27):
--   * Every business starts with Annual, Sick and Casual leave; it can rename
--     them, change the days and add its own.
--   * A year's days are given on 1 January; someone who starts during the year
--     gets a share for the months left (rounded to half days).
--   * One approver: anyone with leave.manage for the staff member's branch.
--   * Unused days carry over into the next year up to a limit set per type.
--
-- Balances are a ledger (leave_ledger): grants, carry-over, days taken,
-- reversals and adjustments are rows; a balance is the sum for a year. Rows are
-- never changed or deleted. Days are working days (from app.expected_day), so
-- weekends, days off and public holidays aren't counted. Approved leave also
-- makes a day "not expected" for attendance, so it isn't an absence.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive, sort_order) values
  ('leave.view', 'leave', 'See staff leave requests, balances and who is off', false, 430),
  ('leave.manage', 'leave', 'Approve or decline leave, adjust balances and set leave types', true, 440);

insert into public.role_templates (system_key, permission_key) values
  ('owner', 'leave.view'), ('owner', 'leave.manage');

insert into public.role_permissions (company_id, role_id, permission_key)
select r.company_id, r.id, p.key
from public.roles r
cross join (values ('leave.view'), ('leave.manage')) as p(key)
where r.system_key = 'owner'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- Days given each year; null = no yearly limit (balance not tracked).
  days_per_year numeric(5, 1) check (days_per_year is null or days_per_year between 0 and 365),
  carry_over_max numeric(5, 1) not null default 0 check (carry_over_max between 0 and 365),
  paid boolean not null default true,
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index leave_types_name_uniq on public.leave_types (company_id, lower(name))
  where archived_at is null;

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  leave_type_id uuid not null,
  start_date date not null,
  end_date date not null,
  half_day boolean not null default false,
  days numeric(5, 1) not null check (days > 0),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  cancelled_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  foreign key (company_id, leave_type_id) references public.leave_types (company_id, id),
  check (end_date >= start_date),
  check (extract(year from start_date) = extract(year from end_date)),
  check (not half_day or start_date = end_date)
);
create index leave_requests_employee_idx on public.leave_requests (employee_id, start_date);
create index leave_requests_company_idx on public.leave_requests (company_id, status, start_date);

create table public.leave_ledger (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  employee_id uuid not null,
  leave_type_id uuid not null,
  year int not null check (year between 2000 and 2200),
  kind text not null check (kind in ('grant', 'carry_over', 'taken', 'reversal', 'adjustment')),
  days numeric(6, 1) not null,
  request_id uuid,
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  foreign key (company_id, leave_type_id) references public.leave_types (company_id, id),
  foreign key (company_id, request_id) references public.leave_requests (company_id, id)
);
-- One yearly grant and one carry-over per person, type and year.
create unique index leave_ledger_once on public.leave_ledger (employee_id, leave_type_id, year, kind)
  where kind in ('grant', 'carry_over');
create index leave_ledger_balance_idx on public.leave_ledger (employee_id, year, leave_type_id);

-- ---------------------------------------------------------------------------
-- 3. Starting leave types for every business
-- ---------------------------------------------------------------------------
create function app.seed_leave_types(p_company uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.leave_types (company_id, name, days_per_year, carry_over_max, sort_order)
  select p_company, t.name, t.days, t.carry, t.sort
  from (values ('Annual leave', 15.0, 5.0, 1), ('Sick leave', 12.0, 0.0, 2), ('Casual leave', 5.0, 0.0, 3))
    as t(name, days, carry, sort)
  where not exists (select 1 from public.leave_types where company_id = p_company);
$$;
revoke all on function app.seed_leave_types(uuid) from public, anon, authenticated;

create function app.companies_seed_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_leave_types(new.id);
  return new;
end;
$$;
create trigger seed_leave_types after insert on public.companies
  for each row execute function app.companies_seed_leave();

select app.seed_leave_types(id) from public.companies;

-- ---------------------------------------------------------------------------
-- 4. Balances
-- ---------------------------------------------------------------------------
create function app.leave_balance(p_employee uuid, p_type uuid, p_year int)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(days), 0) from public.leave_ledger
  where employee_id = p_employee and leave_type_id = p_type and year = p_year;
$$;
revoke all on function app.leave_balance(uuid, uuid, int) from public, anon, authenticated;

-- Make sure a person's grant (and carry-over from last year) exist for a year.
create function app.ensure_leave_year(p_employee uuid, p_year int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  t public.leave_types;
  v_days numeric;
  v_prev numeric;
  v_months int;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or v_emp.status in ('resigned', 'terminated', 'archived') then
    return;
  end if;
  -- Nobody gets leave for a year before they started.
  if v_emp.start_date is not null and extract(year from v_emp.start_date) > p_year then
    return;
  end if;
  for t in select * from public.leave_types
           where company_id = v_emp.company_id and archived_at is null and days_per_year is not null loop
    v_days := t.days_per_year;
    if v_emp.start_date is not null and extract(year from v_emp.start_date) = p_year then
      -- Months left, counting the month they started.
      v_months := 13 - extract(month from v_emp.start_date)::int;
      v_days := round(t.days_per_year * v_months / 12.0 * 2) / 2;
    end if;
    insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, note, created_by)
    values (v_emp.company_id, v_emp.id, t.id, p_year, 'grant', v_days,
            case when v_days <> t.days_per_year then 'Share for the months left in the year' end, null)
    on conflict do nothing;
    -- Carry-over only once the previous year has ended in the business's time zone,
    -- so days taken late in the year still count against it.
    if t.carry_over_max > 0
       and extract(year from app.local_date(v_emp.company_id, now()))::int >= p_year
       and exists (
      select 1 from public.leave_ledger
      where employee_id = v_emp.id and leave_type_id = t.id and year = p_year - 1
    ) then
      v_prev := app.leave_balance(v_emp.id, t.id, p_year - 1);
      if v_prev > 0 then
        insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, note, created_by)
        values (v_emp.company_id, v_emp.id, t.id, p_year, 'carry_over', least(v_prev, t.carry_over_max),
                'Carried over from ' || (p_year - 1), null)
        on conflict do nothing;
      end if;
    end if;
  end loop;
end;
$$;
revoke all on function app.ensure_leave_year(uuid, int) from public, anon, authenticated;

-- Balances for everyone the caller may see (themselves, or leave.view for the branch).
create function public.leave_balances(p_company uuid, p_year int)
returns table (employee_id uuid, leave_type_id uuid, granted numeric, carried numeric, taken numeric,
               adjusted numeric, balance numeric, pending numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  if p_year not between 2000 and 2200 then
    raise exception 'Unknown year' using errcode = '22023';
  end if;
  for e in select x.id from public.employees x
           where x.company_id = p_company and x.status in ('active', 'onboarding', 'on_leave')
             and (app.is_own_staff_record(p_company, x.id)
                  or app.has_staff_permission(p_company, x.id, 'leave.view')) loop
    perform app.ensure_leave_year(e.id, p_year);
  end loop;
  return query
  select l.employee_id, l.leave_type_id,
         coalesce(sum(l.days) filter (where l.kind = 'grant'), 0),
         coalesce(sum(l.days) filter (where l.kind = 'carry_over'), 0),
         -coalesce(sum(l.days) filter (where l.kind in ('taken', 'reversal')), 0),
         coalesce(sum(l.days) filter (where l.kind = 'adjustment'), 0),
         coalesce(sum(l.days), 0),
         coalesce((select sum(r.days) from public.leave_requests r
                   where r.employee_id = l.employee_id and r.leave_type_id = l.leave_type_id
                     and r.status = 'pending' and extract(year from r.start_date) = p_year), 0)
  from public.leave_ledger l
  join public.employees x on x.id = l.employee_id
  where l.company_id = p_company and l.year = p_year
    and (app.is_own_staff_record(p_company, x.id) or app.has_staff_permission(p_company, x.id, 'leave.view'))
  group by l.employee_id, l.leave_type_id;
end;
$$;

-- Working days a request would use (weekends, days off and public holidays aren't counted).
create function app.leave_days(p_employee uuid, p_start date, p_end date, p_half boolean)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_half then 0.5 else 1 end * count(*)
  from generate_series(p_start, p_end, interval '1 day') d
  cross join lateral app.expected_day(p_employee, d::date) x
  where x.scheduled;
$$;
revoke all on function app.leave_days(uuid, date, date, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. The expected working day, now aware of approved leave
-- ---------------------------------------------------------------------------
-- p_with_leave = false is used to count leave days themselves.
create function app.expected_day(p_employee uuid, p_date date, p_with_leave boolean)
returns table (scheduled boolean, starts_at timestamptz, ends_at timestamptz, source text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_with_leave and exists (
    select 1 from public.leave_requests r
    where r.employee_id = p_employee and r.status = 'approved' and not r.half_day
      and p_date between r.start_date and r.end_date
  ) then
    return query select false, null::timestamptz, null::timestamptz, 'leave'::text;
    return;
  end if;
  return query select * from app.expected_day(p_employee, p_date);
end;
$$;
revoke all on function app.expected_day(uuid, date, boolean) from public, anon, authenticated;

create or replace function public.expected_days(p_company uuid, p_from date, p_to date)
returns table (employee_id uuid, work_date date, scheduled boolean, starts_at timestamptz,
               ends_at timestamptz, source text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, d::date, x.scheduled, x.starts_at, x.ends_at, x.source
  from public.employees e
  cross join generate_series(p_from, least(p_to, p_from + 61), interval '1 day') d
  cross join lateral app.expected_day(e.id, d::date, true) x
  where e.company_id = p_company
    and e.status in ('active', 'onboarding', 'on_leave')
    and app.can_see_attendance(p_company, e.id)
  order by 1, 2;
$$;

create or replace function app.attendance_schedule_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_grace int;
  v_mins int;
  v_flags text[];
begin
  v_flags := array(select f from unnest(new.flags) f where f not in ('late', 'left_early', 'unscheduled'));
  new.expected_start := null; new.expected_end := null;
  new.late_minutes := null; new.early_minutes := null; new.overtime_minutes := null;
  if app.company_has_feature(new.company_id, 'full_attendance') then
    select coalesce((select late_grace_minutes from public.attendance_settings
                     where company_id = new.company_id), 10) into v_grace;
    select * into v from app.expected_day(new.employee_id, new.work_date, true);
    if v.scheduled then
      new.expected_start := v.starts_at;
      new.expected_end := v.ends_at;
      v_mins := floor(extract(epoch from new.clock_in_at - v.starts_at) / 60);
      if v_mins > v_grace then
        new.late_minutes := v_mins;
        v_flags := array_append(v_flags, 'late');
      end if;
      if new.clock_out_at is not null then
        v_mins := floor(extract(epoch from v.ends_at - new.clock_out_at) / 60);
        if v_mins > v_grace then
          new.early_minutes := v_mins;
          v_flags := array_append(v_flags, 'left_early');
        end if;
        v_mins := floor(extract(epoch from new.clock_out_at - v.ends_at) / 60);
        if v_mins > v_grace then
          new.overtime_minutes := v_mins;
        end if;
      end if;
    elsif v.source is not null then
      v_flags := array_append(v_flags, 'unscheduled');
    end if;
  end if;
  new.flags := v_flags;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Requests
-- ---------------------------------------------------------------------------
create function app.notify_branch_managers(
  p_company uuid, p_employee uuid, p_permission text, p_title text, p_body text, p_path text, p_dedupe text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branch uuid;
begin
  select branch_id into v_branch from public.employees where id = p_employee;
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select distinct p_company, m.user_id, 'leave', p_title, p_body,
         '/w/' || (select slug from public.companies where id = p_company) || p_path, p_dedupe
  from public.company_members m
  join public.member_roles mr on mr.member_id = m.id
  join public.role_permissions rp on rp.role_id = mr.role_id and rp.permission_key = p_permission
  where m.company_id = p_company and m.status = 'active'
    and (mr.scope_type = 'company' or mr.branch_id = v_branch)
    -- Not the person asking.
    and m.id is distinct from (select member_id from public.employees where id = p_employee)
  on conflict do nothing;
end;
$$;
revoke all on function app.notify_branch_managers(uuid, uuid, text, text, text, text, text)
  from public, anon, authenticated;

-- Shared checks for a new request; returns the working days it uses.
create function app.check_leave_request(
  p_employee public.employees, p_type uuid, p_start date, p_end date, p_half boolean, p_ignore uuid
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.leave_types;
  v_days numeric;
  v_available numeric;
begin
  if not app.company_has_feature(p_employee.company_id, 'leave_requests') then
    raise exception 'feature_not_in_plan:leave_requests' using errcode = 'P0001';
  end if;
  if p_employee.status not in ('active', 'onboarding', 'on_leave') then
    raise exception 'staff_not_active' using errcode = '22023';
  end if;
  select * into v_type from public.leave_types
  where id = p_type and company_id = p_employee.company_id and archived_at is null;
  if v_type.id is null then
    raise exception 'leave_type_not_found' using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end < p_start or (p_half and p_start <> p_end) then
    raise exception 'leave_dates_invalid' using errcode = '22023';
  end if;
  if extract(year from p_start) <> extract(year from p_end) then
    raise exception 'leave_crosses_year' using errcode = '22023';
  end if;
  if p_end - p_start > 120 then
    raise exception 'leave_too_long' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.leave_requests r
    where r.employee_id = p_employee.id and r.status in ('pending', 'approved')
      and r.id is distinct from p_ignore
      and r.start_date <= p_end and r.end_date >= p_start
  ) then
    raise exception 'leave_overlaps' using errcode = '22023';
  end if;
  v_days := app.leave_days(p_employee.id, p_start, p_end, p_half);
  if v_days = 0 then
    raise exception 'leave_no_working_days' using errcode = '22023';
  end if;
  if v_type.days_per_year is not null then
    perform app.ensure_leave_year(p_employee.id, extract(year from p_start)::int);
    v_available := app.leave_balance(p_employee.id, p_type, extract(year from p_start)::int)
      - coalesce((select sum(r.days) from public.leave_requests r
                  where r.employee_id = p_employee.id and r.leave_type_id = p_type
                    and r.status = 'pending' and r.id is distinct from p_ignore
                    and extract(year from r.start_date) = extract(year from p_start)), 0);
    if v_days > v_available then
      raise exception 'leave_not_enough:%', greatest(v_available, 0) using errcode = '22023';
    end if;
  end if;
  return v_days;
end;
$$;
revoke all on function app.check_leave_request(public.employees, uuid, date, date, boolean, uuid)
  from public, anon, authenticated;

create function public.request_leave(
  p_company uuid, p_type uuid, p_start date, p_end date, p_half boolean, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_days numeric;
  v_id uuid;
begin
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  perform 1 from public.employees where id = v_emp.id for update;
  if p_start < app.local_date(p_company, now()) - 30 then
    raise exception 'leave_too_far_back' using errcode = '22023';
  end if;
  v_days := app.check_leave_request(v_emp, p_type, p_start, p_end, coalesce(p_half, false), null);
  insert into public.leave_requests (company_id, employee_id, leave_type_id, start_date, end_date, half_day,
                                     days, reason)
  values (p_company, v_emp.id, p_type, p_start, p_end, coalesce(p_half, false), v_days,
          nullif(trim(coalesce(p_reason, '')), ''))
  returning id into v_id;
  perform app.notify_branch_managers(p_company, v_emp.id, 'leave.manage', 'Leave request',
    v_emp.full_name || ' asked for ' || v_days || ' day' || case when v_days = 1 then '' else 's' end
      || ' of ' || lower((select name from public.leave_types where id = p_type)) || ' from '
      || to_char(p_start, 'FMDD Mon') || '.',
    '/leave', 'leave:' || v_id);
  return v_id;
end;
$$;

-- A manager records leave for someone (approved straight away), e.g. sick leave phoned in.
create function public.record_leave(
  p_employee uuid, p_type uuid, p_start date, p_end date, p_half boolean, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_days numeric;
  v_id uuid;
begin
  select * into v_emp from public.employees where id = p_employee for update;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'leave.manage') then
    raise exception 'leave_not_found' using errcode = '42501';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_leave' using errcode = '42501';
  end if;
  v_days := app.check_leave_request(v_emp, p_type, p_start, p_end, coalesce(p_half, false), null);
  insert into public.leave_requests (company_id, employee_id, leave_type_id, start_date, end_date, half_day,
                                     days, reason, status, decided_by, decided_at)
  values (v_emp.company_id, v_emp.id, p_type, p_start, p_end, coalesce(p_half, false), v_days,
          nullif(trim(coalesce(p_note, '')), ''), 'approved', auth.uid(), now())
  returning id into v_id;
  if (select days_per_year from public.leave_types where id = p_type) is not null then
    insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, request_id)
    values (v_emp.company_id, v_emp.id, p_type, extract(year from p_start)::int, 'taken', -v_days, v_id);
  end if;
  perform app.notify_staff(v_emp.company_id, v_emp.id, 'Leave recorded',
    'Your manager recorded ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ' of leave for you from '
      || to_char(p_start, 'FMDD Mon') || '.',
    '/attendance/leave', 'leave:' || v_id || ':recorded');
  return v_id;
end;
$$;

create function public.decide_leave(p_request uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.leave_requests;
  v_emp public.employees;
begin
  select * into v_req from public.leave_requests where id = p_request for update;
  if v_req.id is null or not app.has_staff_permission(v_req.company_id, v_req.employee_id, 'leave.manage') then
    raise exception 'leave_not_found' using errcode = '42501';
  end if;
  if app.is_own_staff_record(v_req.company_id, v_req.employee_id) then
    raise exception 'own_leave' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'leave_already_decided' using errcode = '22023';
  end if;
  select * into v_emp from public.employees where id = v_req.employee_id for update;
  if p_approve then
    -- Balances or the calendar may have changed since the request: check again.
    perform app.check_leave_request(v_emp, v_req.leave_type_id, v_req.start_date, v_req.end_date,
                                    v_req.half_day, v_req.id);
    if (select days_per_year from public.leave_types where id = v_req.leave_type_id) is not null then
      insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, request_id)
      values (v_req.company_id, v_req.employee_id, v_req.leave_type_id, extract(year from v_req.start_date)::int,
              'taken', -v_req.days, v_req.id);
    end if;
  end if;
  update public.leave_requests
  set status = case when p_approve then 'approved' else 'declined' end, decided_by = auth.uid(),
      decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '')
  where id = v_req.id;
  perform app.notify_staff(v_req.company_id, v_req.employee_id,
    case when p_approve then 'Leave approved' else 'Leave declined' end,
    'Your leave from ' || to_char(v_req.start_date, 'FMDD Mon') || ' was '
      || case when p_approve then 'approved.' else 'declined.' end,
    '/attendance/leave', 'leave:' || v_req.id || ':decided');
end;
$$;

-- The staff member cancels a request (approved leave only before it starts);
-- a manager can cancel approved leave at any time. Days taken are given back.
create function public.cancel_leave(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.leave_requests;
  v_own boolean;
begin
  select * into v_req from public.leave_requests where id = p_request for update;
  if v_req.id is null then
    raise exception 'leave_not_found' using errcode = '42501';
  end if;
  v_own := app.is_own_staff_record(v_req.company_id, v_req.employee_id);
  if not v_own and not app.has_staff_permission(v_req.company_id, v_req.employee_id, 'leave.manage') then
    raise exception 'leave_not_found' using errcode = '42501';
  end if;
  if v_req.status not in ('pending', 'approved') then
    raise exception 'leave_already_decided' using errcode = '22023';
  end if;
  if v_own and v_req.status = 'approved' and v_req.start_date <= app.local_date(v_req.company_id, now())
     and not app.has_staff_permission(v_req.company_id, v_req.employee_id, 'leave.manage') then
    raise exception 'leave_already_started' using errcode = '22023';
  end if;
  if v_req.status = 'approved' and exists (
    select 1 from public.leave_ledger where request_id = v_req.id and kind = 'taken'
  ) then
    insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, request_id)
    values (v_req.company_id, v_req.employee_id, v_req.leave_type_id, extract(year from v_req.start_date)::int,
            'reversal', v_req.days, v_req.id);
  end if;
  update public.leave_requests set status = 'cancelled', cancelled_at = now() where id = v_req.id;
  if not v_own then
    perform app.notify_staff(v_req.company_id, v_req.employee_id, 'Leave cancelled',
      'Your leave from ' || to_char(v_req.start_date, 'FMDD Mon') || ' was cancelled by your manager.',
      '/attendance/leave', 'leave:' || v_req.id || ':cancelled');
  end if;
end;
$$;

create function public.adjust_leave_balance(
  p_employee uuid, p_type uuid, p_year int, p_days numeric, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'leave.manage') then
    raise exception 'leave_not_found' using errcode = '42501';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_leave' using errcode = '42501';
  end if;
  if p_days is null or p_days = 0 or abs(p_days) > 365 or p_days * 2 <> round(p_days * 2) then
    raise exception 'leave_adjustment_invalid' using errcode = '22023';
  end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'leave_note_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.leave_types where id = p_type and company_id = v_emp.company_id
                 and days_per_year is not null) then
    raise exception 'leave_type_not_found' using errcode = '22023';
  end if;
  perform app.ensure_leave_year(v_emp.id, p_year);
  insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days, note)
  values (v_emp.company_id, v_emp.id, p_type, p_year, 'adjustment', p_days, left(trim(p_note), 300));
end;
$$;

-- Who is off between two dates, for people the caller may see. Staff see only names and dates
-- for their own branch (team availability), never the type or reason of someone else's leave.
create function public.leave_calendar(p_company uuid, p_from date, p_to date)
returns table (request_id uuid, employee_id uuid, full_name text, start_date date, end_date date,
               half_day boolean, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, e.id, e.full_name, r.start_date, r.end_date, r.half_day, r.status
  from public.leave_requests r
  join public.employees e on e.id = r.employee_id
  where r.company_id = p_company and r.status in ('pending', 'approved')
    and r.start_date <= p_to and r.end_date >= p_from and p_to - p_from <= 92
    and (app.has_staff_permission(p_company, e.id, 'leave.view')
         or (r.status = 'approved' and app.is_member(p_company)
             and (app.my_employee(p_company)).id is not null
             and e.branch_id is not distinct from (app.my_employee(p_company)).branch_id))
  order by r.start_date, e.full_name;
$$;

-- Daily: make sure everyone has this year's leave (grants and carry-over).
create function app.refresh_leave_years()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  n int := 0;
begin
  for e in select x.id, extract(year from app.local_date(x.company_id, now()))::int as y
           from public.employees x
           where x.status in ('active', 'onboarding', 'on_leave') loop
    perform app.ensure_leave_year(e.id, e.y);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function app.refresh_leave_years() from public, anon, authenticated;
grant execute on function app.refresh_leave_years() to service_role;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.leave_balances(uuid, int)',
    'public.request_leave(uuid, uuid, date, date, boolean, text)',
    'public.record_leave(uuid, uuid, date, date, boolean, text)',
    'public.decide_leave(uuid, boolean, text)',
    'public.cancel_leave(uuid)',
    'public.adjust_leave_balance(uuid, uuid, int, numeric, text)',
    'public.leave_calendar(uuid, date, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Row security and privileges
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['leave_types', 'leave_requests', 'leave_ledger'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;
create trigger prevent_company_change before update on public.leave_types
  for each row execute function app.prevent_company_change();
create trigger leave_ledger_append_only before update or delete on public.leave_ledger
  for each row execute function app.block_mutation();

grant select on public.leave_types to authenticated;
grant insert (company_id, name, days_per_year, carry_over_max, paid, sort_order) on public.leave_types to authenticated;
grant update (name, days_per_year, carry_over_max, paid, sort_order, archived_at, updated_at)
  on public.leave_types to authenticated;
create policy leave_types_select on public.leave_types for select to authenticated
  using (app.is_member(company_id));
create policy leave_types_insert on public.leave_types for insert to authenticated
  with check (app.has_company_permission(company_id, 'leave.manage'));
create policy leave_types_update on public.leave_types for update to authenticated
  using (app.has_company_permission(company_id, 'leave.manage'))
  with check (app.has_company_permission(company_id, 'leave.manage'));

grant select on public.leave_requests to authenticated;
create policy leave_requests_select on public.leave_requests for select to authenticated
  using (app.is_own_staff_record(company_id, employee_id)
         or app.has_staff_permission(company_id, employee_id, 'leave.view'));

grant select on public.leave_ledger to authenticated;
create policy leave_ledger_select on public.leave_ledger for select to authenticated
  using (app.is_own_staff_record(company_id, employee_id)
         or app.has_staff_permission(company_id, employee_id, 'leave.view'));

-- People who may see leave need the staff names it belongs to.
drop policy employees_select on public.employees;
create policy employees_select on public.employees for select to authenticated
  using (
    app.has_permission_for(company_id, 'staff.view', branch_id)
    or app.has_permission_for(company_id, 'attendance.view', branch_id)
    or app.has_permission_for(company_id, 'leave.view', branch_id)
    or member_id = (select app.member_id_for(company_id))
  );

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('wohkah-leave-years', '7 * * * *', 'select app.refresh_leave_years()');
  end if;
end;
$$;
