-- =============================================================================
-- Phase 4 (stage 2): working hours, rosters, shift swaps, breaks, late and
-- early flags, and correction requests. Starter plan and above
-- (feature full_attendance).
--
-- What a staff member is expected to work on a day, in order:
--   1. a roster shift for that day (or a day off on the roster);
--   2. a public holiday for the business or their branch: not a work day;
--   3. their own regular working hours;
--   4. the business's working days and hours (companies.working_days etc.).
-- Late, left early and overtime are worked out by the database whenever a
-- record's times change (clock, by hand, or an approved correction).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columns and constraints
-- ---------------------------------------------------------------------------
alter table public.attendance_settings
  add column late_grace_minutes int not null default 10 check (late_grace_minutes between 0 and 120);
grant insert (late_grace_minutes, updated_at) on public.attendance_settings to authenticated;
grant update (late_grace_minutes, updated_at) on public.attendance_settings to authenticated;

alter table public.attendance_records
  add column expected_start timestamptz,
  add column expected_end timestamptz,
  add column late_minutes int,
  add column early_minutes int,
  add column overtime_minutes int,
  add column break_minutes int not null default 0;
alter table public.attendance_records drop constraint attendance_records_source_check;
alter table public.attendance_records
  add constraint attendance_records_source_check check (source in ('clock', 'manual', 'correction'));

alter table public.attendance_events drop constraint attendance_events_kind_check;
alter table public.attendance_events
  add constraint attendance_events_kind_check
  check (kind in ('clock_in', 'clock_out', 'manual', 'auto_closed', 'break_start', 'break_end', 'corrected'));

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.staff_work_hours (
  employee_id uuid primary key,
  company_id uuid not null,
  working_days smallint[] not null check (working_days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  start_time time not null,
  end_time time not null,
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete cascade
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  work_date date not null,
  start_time time,
  end_time time,
  day_off boolean not null default false,
  location_id uuid,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  -- Deferrable so two people's shifts on the same day can be swapped.
  constraint shifts_one_per_day unique (employee_id, work_date) deferrable initially immediate,
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete cascade,
  foreign key (company_id, location_id) references public.work_locations (company_id, id),
  check (day_off or (start_time is not null and end_time is not null and end_time > start_time)),
  check (not day_off or (start_time is null and end_time is null))
);
create index shifts_day_idx on public.shifts (company_id, work_date);

create table public.shift_swap_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  shift_id uuid not null,
  requester_id uuid not null,
  colleague_id uuid not null,
  -- The colleague's shift to take in return; null = give the shift away.
  colleague_shift_id uuid,
  reason text check (reason is null or char_length(reason) <= 300),
  status text not null default 'with_colleague'
    check (status in ('with_colleague', 'with_manager', 'approved', 'declined', 'cancelled')),
  colleague_answered_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, shift_id) references public.shifts (company_id, id) on delete cascade,
  foreign key (company_id, colleague_shift_id) references public.shifts (company_id, id) on delete cascade,
  foreign key (company_id, requester_id) references public.employees (company_id, id),
  foreign key (company_id, colleague_id) references public.employees (company_id, id),
  check (requester_id <> colleague_id)
);
create unique index shift_swap_one_open on public.shift_swap_requests (shift_id)
  where status in ('with_colleague', 'with_manager');

create table public.attendance_breaks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  record_id uuid not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  foreign key (company_id, record_id) references public.attendance_records (company_id, id) on delete cascade,
  check (ended_at is null or ended_at > started_at)
);
create unique index attendance_breaks_one_open on public.attendance_breaks (record_id) where ended_at is null;

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  work_date date not null,
  clock_in_at timestamptz not null,
  clock_out_at timestamptz,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  check (clock_out_at is null or clock_out_at > clock_in_at)
);
create unique index attendance_corrections_one_pending on public.attendance_corrections (employee_id, work_date)
  where status = 'pending';

-- ---------------------------------------------------------------------------
-- 3. What a staff member is expected to work on a day
-- ---------------------------------------------------------------------------
create function app.expected_day(p_employee uuid, p_date date)
returns table (scheduled boolean, starts_at timestamptz, ends_at timestamptz, source text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_co public.companies;
  v_shift public.shifts;
  v_hours public.staff_work_hours;
  v_days smallint[];
  v_start time;
  v_end time;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null then
    return;
  end if;
  select * into v_co from public.companies where id = v_emp.company_id;
  select * into v_shift from public.shifts where employee_id = p_employee and work_date = p_date;
  if v_shift.id is not null then
    if v_shift.day_off then
      return query select false, null::timestamptz, null::timestamptz, 'day_off'::text;
    else
      return query select true, (p_date + v_shift.start_time) at time zone v_co.timezone,
                          (p_date + v_shift.end_time) at time zone v_co.timezone, 'shift'::text;
    end if;
    return;
  end if;
  if exists (select 1 from public.public_holidays h
             where h.company_id = v_emp.company_id and h.holiday_date = p_date
               and (h.branch_id is null or h.branch_id = v_emp.branch_id)) then
    return query select false, null::timestamptz, null::timestamptz, 'holiday'::text;
    return;
  end if;
  select * into v_hours from public.staff_work_hours where employee_id = p_employee;
  if v_hours.employee_id is not null then
    v_days := v_hours.working_days; v_start := v_hours.start_time; v_end := v_hours.end_time;
  else
    v_days := v_co.working_days; v_start := v_co.work_start; v_end := v_co.work_end;
  end if;
  if extract(dow from p_date)::smallint = any (v_days) then
    return query select true, (p_date + v_start) at time zone v_co.timezone,
                        (p_date + v_end) at time zone v_co.timezone,
                        case when v_hours.employee_id is null then 'business' else 'hours' end;
  else
    return query select false, null::timestamptz, null::timestamptz, 'day_off'::text;
  end if;
end;
$$;
revoke all on function app.expected_day(uuid, date) from public, anon, authenticated;

-- Expected hours for every staff member the caller may see, over up to 62 days.
create function public.expected_days(p_company uuid, p_from date, p_to date)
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
  cross join lateral app.expected_day(e.id, d::date) x
  where e.company_id = p_company
    and e.status in ('active', 'onboarding', 'on_leave')
    and app.can_see_attendance(p_company, e.id)
  order by 1, 2;
$$;

-- Late, left early and overtime, whenever a record's times change.
create function app.attendance_schedule_fields()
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
    select * into v from app.expected_day(new.employee_id, new.work_date);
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
create trigger attendance_schedule_fields
  before insert or update of clock_in_at, clock_out_at, work_date on public.attendance_records
  for each row execute function app.attendance_schedule_fields();

-- ---------------------------------------------------------------------------
-- 4. Position check shared by clock actions and breaks
-- ---------------------------------------------------------------------------
create function app.attendance_position(
  p_company uuid, p_emp public.employees, p_lat float8, p_lng float8, p_accuracy float8,
  out location_id uuid, out location_name text, out distance float8, out flags text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_max int;
  v_loc record;
begin
  flags := '{}';
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_accuracy is null or p_accuracy <= 0 then
    raise exception 'location_missing' using errcode = '22023';
  end if;
  select coalesce((select max_accuracy_m from public.attendance_settings where company_id = p_company), 100)
  into v_max;
  if p_accuracy > v_max then
    raise exception 'location_not_accurate:%', round(p_accuracy) using errcode = '22023';
  end if;
  select w.id, w.name, w.radius_m,
         app.distance_m(p_lat, p_lng, w.latitude::float8, w.longitude::float8) as d
  into v_loc
  from public.work_locations w
  where w.company_id = p_company and w.archived_at is null and w.latitude is not null
    and (w.branch_id is null or p_emp.branch_id is null or w.branch_id = p_emp.branch_id)
  order by 4
  limit 1;
  if v_loc.id is null then
    raise exception 'no_work_location' using errcode = '22023';
  end if;
  if v_loc.d > v_loc.radius_m then
    raise exception 'not_at_work_location:%:%', round(v_loc.d), v_loc.name using errcode = '22023';
  end if;
  if p_accuracy > v_loc.radius_m then
    flags := array_append(flags, 'low_accuracy');
  end if;
  location_id := v_loc.id;
  location_name := v_loc.name;
  distance := v_loc.d;
end;
$$;
revoke all on function app.attendance_position(uuid, public.employees, float8, float8, float8, out uuid, out text, out float8, out text[])
  from public, anon, authenticated;

-- The clock action, now using the shared position check and ending an open break at clock-out.
create or replace function public.clock_attendance(
  p_company uuid, p_action text, p_lat float8, p_lng float8, p_accuracy float8,
  p_request_id uuid, p_photo_path text default null, p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_settings public.attendance_settings;
  v_pos record;
  v_record public.attendance_records;
  v_event public.attendance_events;
  v_now timestamptz := now();
  v_date date;
  v_flags text[];
  v_in public.attendance_events;
begin
  if p_action not in ('in', 'out') then
    raise exception 'Unknown clock action' using errcode = '22023';
  end if;
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  perform 1 from public.employees where id = v_emp.id for update;

  select * into v_event from public.attendance_events where request_id = p_request_id;
  if v_event.id is not null then
    if v_event.employee_id <> v_emp.id then
      raise exception 'Unknown request' using errcode = '22023';
    end if;
    return jsonb_build_object('record_id', v_event.record_id, 'action', p_action, 'at', v_event.at,
      'location', (select name from public.work_locations where id = v_event.location_id),
      'distance_m', v_event.distance_m, 'repeated', true);
  end if;

  if v_emp.status not in ('active', 'onboarding') then
    raise exception 'staff_not_active' using errcode = '22023';
  end if;
  if not app.company_has_feature(p_company, 'gps_clock_in') then
    raise exception 'feature_not_in_plan:gps_clock_in' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.attendance_notice_acceptances
    where employee_id = v_emp.id and version = app.attendance_notice_version()
  ) then
    raise exception 'location_notice_required' using errcode = '22023';
  end if;

  select * into v_pos from app.attendance_position(p_company, v_emp, p_lat, p_lng, p_accuracy);
  v_flags := v_pos.flags;

  select * into v_settings from public.attendance_settings where company_id = p_company;
  if coalesce(v_settings.require_photo, false) then
    if p_photo_path is null or p_photo_path not like p_company::text || '/' || v_emp.id::text || '/%' then
      raise exception 'photo_required' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects o
                   where o.bucket_id = 'attendance-photos' and o.name = p_photo_path) then
      raise exception 'photo_required' using errcode = '22023';
    end if;
  else
    p_photo_path := null;
  end if;

  select * into v_record from public.attendance_records where employee_id = v_emp.id and status = 'open';
  if p_action = 'in' then
    if v_record.id is not null then
      raise exception 'already_clocked_in' using errcode = '22023';
    end if;
    v_date := app.local_date(p_company, v_now);
    if exists (select 1 from public.attendance_records where employee_id = v_emp.id and work_date = v_date) then
      raise exception 'already_clocked_out_today' using errcode = '22023';
    end if;
    insert into public.attendance_records (company_id, employee_id, work_date, clock_in_at,
                                           in_location_id, flags, in_photo_path, created_by)
    values (p_company, v_emp.id, v_date, v_now, v_pos.location_id, v_flags, p_photo_path, auth.uid())
    returning * into v_record;
  else
    if v_record.id is null then
      raise exception 'not_clocked_in' using errcode = '22023';
    end if;
    -- Clocking out ends a break that is still going.
    update public.attendance_breaks set ended_at = v_now where record_id = v_record.id and ended_at is null;
    select * into v_in from public.attendance_events where record_id = v_record.id and kind = 'clock_in' limit 1;
    if v_in.id is not null and v_in.latitude = round(p_lat::numeric, 6) and v_in.longitude = round(p_lng::numeric, 6)
       and v_now - v_record.clock_in_at > interval '1 hour' then
      v_flags := array_append(v_flags, 'same_position');
    end if;
    if v_now - v_record.clock_in_at > interval '16 hours' then
      v_flags := array_append(v_flags, 'long_shift');
    end if;
    update public.attendance_records
    set clock_out_at = v_now, out_location_id = v_pos.location_id, status = 'closed',
        flags = (select array(select distinct unnest(flags || v_flags))),
        break_minutes = coalesce((select sum(floor(extract(epoch from b.ended_at - b.started_at) / 60))::int
                                  from public.attendance_breaks b where b.record_id = v_record.id), 0),
        out_photo_path = p_photo_path, updated_at = v_now
    where id = v_record.id
    returning * into v_record;
  end if;

  insert into public.attendance_events (company_id, employee_id, record_id, kind, at, latitude, longitude,
                                        accuracy_m, distance_m, location_id, request_id, user_agent, photo_path)
  values (p_company, v_emp.id, v_record.id, case p_action when 'in' then 'clock_in' else 'clock_out' end,
          v_now, round(p_lat::numeric, 6), round(p_lng::numeric, 6), round(p_accuracy::numeric, 1),
          round(v_pos.distance::numeric, 1), v_pos.location_id, p_request_id, left(p_user_agent, 300), p_photo_path);

  return jsonb_build_object('record_id', v_record.id, 'action', p_action, 'at', v_now,
    'location', v_pos.location_name, 'distance_m', round(v_pos.distance), 'repeated', false,
    'late_minutes', v_record.late_minutes);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Breaks (start and end at an approved work location)
-- ---------------------------------------------------------------------------
create function public.attendance_break(
  p_company uuid, p_action text, p_lat float8, p_lng float8, p_accuracy float8, p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_pos record;
  v_record public.attendance_records;
  v_event public.attendance_events;
  v_now timestamptz := now();
begin
  if p_action not in ('start', 'end') then
    raise exception 'Unknown break action' using errcode = '22023';
  end if;
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  perform 1 from public.employees where id = v_emp.id for update;
  select * into v_event from public.attendance_events where request_id = p_request_id;
  if v_event.id is not null then
    if v_event.employee_id <> v_emp.id then
      raise exception 'Unknown request' using errcode = '22023';
    end if;
    return jsonb_build_object('action', p_action, 'at', v_event.at, 'repeated', true);
  end if;
  if not app.company_has_feature(p_company, 'full_attendance') then
    raise exception 'feature_not_in_plan:full_attendance' using errcode = 'P0001';
  end if;
  select * into v_record from public.attendance_records where employee_id = v_emp.id and status = 'open';
  if v_record.id is null then
    raise exception 'not_clocked_in' using errcode = '22023';
  end if;
  select * into v_pos from app.attendance_position(p_company, v_emp, p_lat, p_lng, p_accuracy);
  if p_action = 'start' then
    if exists (select 1 from public.attendance_breaks where record_id = v_record.id and ended_at is null) then
      raise exception 'already_on_break' using errcode = '22023';
    end if;
    insert into public.attendance_breaks (company_id, employee_id, record_id, started_at)
    values (p_company, v_emp.id, v_record.id, v_now);
  else
    update public.attendance_breaks set ended_at = v_now
    where record_id = v_record.id and ended_at is null;
    if not found then
      raise exception 'not_on_break' using errcode = '22023';
    end if;
    update public.attendance_records
    set break_minutes = coalesce((select sum(floor(extract(epoch from b.ended_at - b.started_at) / 60))::int
                                  from public.attendance_breaks b
                                  where b.record_id = v_record.id and b.ended_at is not null), 0),
        updated_at = v_now
    where id = v_record.id;
  end if;
  insert into public.attendance_events (company_id, employee_id, record_id, kind, at, latitude, longitude,
                                        accuracy_m, distance_m, location_id, request_id)
  values (p_company, v_emp.id, v_record.id, 'break_' || p_action, v_now, round(p_lat::numeric, 6),
          round(p_lng::numeric, 6), round(p_accuracy::numeric, 1), round(v_pos.distance::numeric, 1),
          v_pos.location_id, p_request_id);
  return jsonb_build_object('action', p_action, 'at', v_now, 'repeated', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Shift swaps: the colleague agrees, then a manager approves
-- ---------------------------------------------------------------------------
create function app.notify_attendance_managers(
  p_company uuid, p_employee uuid, p_title text, p_body text, p_path text, p_dedupe text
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
  select distinct p_company, m.user_id, 'attendance', p_title, p_body,
         '/w/' || (select slug from public.companies where id = p_company) || p_path, p_dedupe
  from public.company_members m
  join public.member_roles mr on mr.member_id = m.id
  join public.role_permissions rp on rp.role_id = mr.role_id and rp.permission_key = 'attendance.manage'
  where m.company_id = p_company and m.status = 'active'
    and (mr.scope_type = 'company' or mr.branch_id = v_branch)
  on conflict do nothing;
end;
$$;
revoke all on function app.notify_attendance_managers(uuid, uuid, text, text, text, text) from public, anon, authenticated;

create function app.notify_staff(
  p_company uuid, p_employee uuid, p_title text, p_body text, p_path text, p_dedupe text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select p_company, m.user_id, 'attendance', p_title, p_body,
         '/w/' || (select slug from public.companies where id = p_company) || p_path, p_dedupe
  from public.employees e join public.company_members m on m.id = e.member_id and m.status = 'active'
  where e.id = p_employee
  on conflict do nothing;
$$;
revoke all on function app.notify_staff(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- Colleagues a staff member can offer a shift to (names only).
create function public.swap_colleagues(p_company uuid)
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.full_name
  from public.employees e
  where e.company_id = p_company and e.status in ('active', 'onboarding') and e.member_id is not null
    and e.id <> coalesce((app.my_employee(p_company)).id, '00000000-0000-0000-0000-000000000000'::uuid)
    and (app.my_employee(p_company)).id is not null
  order by e.full_name;
$$;

create function public.request_shift_swap(
  p_shift uuid, p_colleague uuid, p_colleague_shift uuid, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_other public.shifts;
  v_emp public.employees;
  v_col public.employees;
  v_id uuid;
begin
  select * into v_shift from public.shifts where id = p_shift;
  if v_shift.id is null then
    raise exception 'shift_not_found' using errcode = '22023';
  end if;
  v_emp := app.my_employee(v_shift.company_id);
  if v_emp.id is null or v_emp.id <> v_shift.employee_id then
    raise exception 'shift_not_yours' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_shift.company_id, 'full_attendance') then
    raise exception 'feature_not_in_plan:full_attendance' using errcode = 'P0001';
  end if;
  if v_shift.work_date < app.local_date(v_shift.company_id, now()) or v_shift.day_off then
    raise exception 'shift_not_swappable' using errcode = '22023';
  end if;
  select * into v_col from public.employees where id = p_colleague and company_id = v_shift.company_id
    and status in ('active', 'onboarding') and member_id is not null;
  if v_col.id is null or v_col.id = v_emp.id then
    raise exception 'colleague_not_found' using errcode = '22023';
  end if;
  if p_colleague_shift is not null then
    select * into v_other from public.shifts where id = p_colleague_shift;
    if v_other.id is null or v_other.employee_id <> v_col.id or v_other.day_off
       or v_other.work_date < app.local_date(v_shift.company_id, now()) then
      raise exception 'shift_not_swappable' using errcode = '22023';
    end if;
  end if;
  insert into public.shift_swap_requests (company_id, shift_id, requester_id, colleague_id,
                                          colleague_shift_id, reason)
  values (v_shift.company_id, v_shift.id, v_emp.id, v_col.id, p_colleague_shift,
          nullif(trim(coalesce(p_reason, '')), ''))
  returning id into v_id;
  perform app.notify_staff(v_shift.company_id, v_col.id, 'Shift swap request',
    v_emp.full_name || ' asked you to take their shift on ' || to_char(v_shift.work_date, 'FMDay DD Mon') || '.',
    '/attendance/shifts', 'swap:' || v_id || ':colleague');
  return v_id;
exception when unique_violation then
  raise exception 'swap_already_requested' using errcode = '23505';
end;
$$;

create function public.answer_shift_swap(p_request uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.shift_swap_requests;
begin
  select * into v_req from public.shift_swap_requests where id = p_request for update;
  if v_req.id is null or (app.my_employee(v_req.company_id)).id is distinct from v_req.colleague_id then
    raise exception 'swap_not_found' using errcode = '42501';
  end if;
  if v_req.status <> 'with_colleague' then
    raise exception 'swap_already_answered' using errcode = '22023';
  end if;
  update public.shift_swap_requests
  set status = case when p_accept then 'with_manager' else 'declined' end, colleague_answered_at = now()
  where id = v_req.id;
  if p_accept then
    perform app.notify_attendance_managers(v_req.company_id, v_req.requester_id, 'Shift swap to approve',
      'Two staff members agreed to swap a shift.', '/attendance/schedules', 'swap:' || v_req.id || ':manager');
  else
    perform app.notify_staff(v_req.company_id, v_req.requester_id, 'Shift swap declined',
      'Your colleague can''t take your shift.', '/attendance/shifts', 'swap:' || v_req.id || ':declined');
  end if;
end;
$$;

create function public.cancel_shift_swap(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.shift_swap_requests;
begin
  select * into v_req from public.shift_swap_requests where id = p_request for update;
  if v_req.id is null or (app.my_employee(v_req.company_id)).id is distinct from v_req.requester_id then
    raise exception 'swap_not_found' using errcode = '42501';
  end if;
  if v_req.status not in ('with_colleague', 'with_manager') then
    raise exception 'swap_already_answered' using errcode = '22023';
  end if;
  update public.shift_swap_requests set status = 'cancelled' where id = v_req.id;
end;
$$;

create function public.decide_shift_swap(p_request uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.shift_swap_requests;
begin
  select * into v_req from public.shift_swap_requests where id = p_request for update;
  if v_req.id is null
     or not app.has_staff_permission(v_req.company_id, v_req.requester_id, 'attendance.manage')
     or not app.has_staff_permission(v_req.company_id, v_req.colleague_id, 'attendance.manage') then
    raise exception 'swap_not_found' using errcode = '42501';
  end if;
  if v_req.status <> 'with_manager' then
    raise exception 'swap_already_answered' using errcode = '22023';
  end if;
  if p_approve then
    set constraints public.shifts_one_per_day deferred;
    update public.shifts set employee_id = v_req.colleague_id, updated_at = now() where id = v_req.shift_id;
    if v_req.colleague_shift_id is not null then
      update public.shifts set employee_id = v_req.requester_id, updated_at = now()
      where id = v_req.colleague_shift_id;
    end if;
    begin
      set constraints public.shifts_one_per_day immediate;
    exception when unique_violation then
      raise exception 'swap_clash' using errcode = '23505';
    end;
  end if;
  update public.shift_swap_requests
  set status = case when p_approve then 'approved' else 'declined' end, decided_by = auth.uid(), decided_at = now()
  where id = v_req.id;
  perform app.notify_staff(v_req.company_id, e, case when p_approve then 'Shift swap approved' else 'Shift swap declined' end,
    case when p_approve then 'Your manager approved the shift swap. Check your shifts.'
         else 'Your manager declined the shift swap.' end,
    '/attendance/shifts', 'swap:' || v_req.id || ':decided')
  from unnest(array[v_req.requester_id, v_req.colleague_id]) e;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Corrections: the staff member asks, a manager approves
-- ---------------------------------------------------------------------------
create function public.request_attendance_correction(
  p_company uuid, p_date date, p_in timestamptz, p_out timestamptz, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_id uuid;
begin
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  if not app.company_has_feature(p_company, 'full_attendance') then
    raise exception 'feature_not_in_plan:full_attendance' using errcode = 'P0001';
  end if;
  if p_in is null or p_in > now() or (p_out is not null and (p_out <= p_in or p_out > now()))
     or (p_out is not null and p_out - p_in > interval '24 hours')
     or p_date > app.local_date(p_company, now()) or p_date < app.local_date(p_company, now()) - 60 then
    raise exception 'attendance_times_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.attendance_records r where r.employee_id = v_emp.id
             and r.work_date = p_date and r.status = 'open') then
    raise exception 'correction_while_open' using errcode = '22023';
  end if;
  insert into public.attendance_corrections (company_id, employee_id, work_date, clock_in_at, clock_out_at, reason)
  values (p_company, v_emp.id, p_date, p_in, p_out, trim(coalesce(p_reason, '')))
  returning id into v_id;
  perform app.notify_attendance_managers(p_company, v_emp.id, 'Attendance correction to review',
    v_emp.full_name || ' asked to correct their attendance on ' || to_char(p_date, 'FMDay DD Mon') || '.',
    '/attendance/corrections', 'correction:' || v_id);
  return v_id;
exception when unique_violation then
  raise exception 'correction_pending' using errcode = '23505';
end;
$$;

create function public.cancel_attendance_correction(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.attendance_corrections;
begin
  select * into v from public.attendance_corrections where id = p_id for update;
  if v.id is null or (app.my_employee(v.company_id)).id is distinct from v.employee_id then
    raise exception 'correction_not_found' using errcode = '42501';
  end if;
  if v.status <> 'pending' then
    raise exception 'correction_decided' using errcode = '22023';
  end if;
  update public.attendance_corrections set status = 'cancelled' where id = v.id;
end;
$$;

create function public.decide_attendance_correction(p_id uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.attendance_corrections;
  v_record public.attendance_records;
begin
  select * into v from public.attendance_corrections where id = p_id for update;
  if v.id is null or not app.has_staff_permission(v.company_id, v.employee_id, 'attendance.manage') then
    raise exception 'correction_not_found' using errcode = '42501';
  end if;
  if app.is_own_staff_record(v.company_id, v.employee_id) then
    raise exception 'own_attendance' using errcode = '42501';
  end if;
  if v.status <> 'pending' then
    raise exception 'correction_decided' using errcode = '22023';
  end if;
  if p_approve then
    select * into v_record from public.attendance_records
    where employee_id = v.employee_id and work_date = v.work_date for update;
    if v_record.id is not null then
      if v_record.status = 'open' then
        raise exception 'correction_while_open' using errcode = '22023';
      end if;
      update public.attendance_records
      set clock_in_at = v.clock_in_at, clock_out_at = v.clock_out_at,
          status = case when v.clock_out_at is null then 'missed_clock_out' else 'closed' end,
          flags = array(select distinct f from unnest(array_append(
                    array(select x from unnest(flags) x where x <> 'missed_clock_out'), 'corrected')) f),
          updated_at = now()
      where id = v_record.id
      returning * into v_record;
    else
      insert into public.attendance_records (company_id, employee_id, work_date, clock_in_at, clock_out_at,
                                             status, source, flags, note, created_by)
      values (v.company_id, v.employee_id, v.work_date, v.clock_in_at, v.clock_out_at,
              case when v.clock_out_at is null then 'missed_clock_out' else 'closed' end,
              'correction', '{corrected}', left(v.reason, 500), auth.uid())
      returning * into v_record;
    end if;
    insert into public.attendance_events (company_id, employee_id, record_id, kind)
    values (v.company_id, v.employee_id, v_record.id, 'corrected');
  end if;
  update public.attendance_corrections
  set status = case when p_approve then 'approved' else 'declined' end, decided_by = auth.uid(),
      decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '')
  where id = v.id;
  perform app.notify_staff(v.company_id, v.employee_id,
    case when p_approve then 'Attendance corrected' else 'Correction declined' end,
    case when p_approve then 'Your attendance on ' || to_char(v.work_date, 'FMDay DD Mon') || ' was corrected.'
         else 'Your manager declined your correction for ' || to_char(v.work_date, 'FMDay DD Mon') || '.' end,
    '/attendance/history?month=' || to_char(v.work_date, 'YYYY-MM'), 'correction:' || v.id || ':decided');
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.expected_days(uuid, date, date)',
    'public.attendance_break(uuid, text, float8, float8, float8, uuid)',
    'public.swap_colleagues(uuid)',
    'public.request_shift_swap(uuid, uuid, uuid, text)',
    'public.answer_shift_swap(uuid, boolean)',
    'public.cancel_shift_swap(uuid)',
    'public.decide_shift_swap(uuid, boolean)',
    'public.request_attendance_correction(uuid, date, timestamptz, timestamptz, text)',
    'public.cancel_attendance_correction(uuid)',
    'public.decide_attendance_correction(uuid, boolean, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Row security and privileges
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['staff_work_hours', 'shifts', 'shift_swap_requests', 'attendance_breaks',
                           'attendance_corrections'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;
create trigger prevent_company_change before update on public.shifts
  for each row execute function app.prevent_company_change();
create trigger prevent_company_change before update on public.staff_work_hours
  for each row execute function app.prevent_company_change();

-- Regular hours: managers set them; the staff member can see their own.
grant select, delete on public.staff_work_hours to authenticated;
grant insert (employee_id, company_id, working_days, start_time, end_time, updated_at)
  on public.staff_work_hours to authenticated;
grant update (working_days, start_time, end_time, updated_at) on public.staff_work_hours to authenticated;
create policy staff_work_hours_select on public.staff_work_hours for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));
create policy staff_work_hours_write on public.staff_work_hours for all to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'attendance.manage')
         and app.company_has_feature(company_id, 'full_attendance'))
  with check (app.has_staff_permission(company_id, employee_id, 'attendance.manage')
              and app.company_has_feature(company_id, 'full_attendance'));

-- The roster: everyone in the business can see it, like a roster on the wall.
grant select, delete on public.shifts to authenticated;
grant insert (company_id, employee_id, work_date, start_time, end_time, day_off, location_id, note)
  on public.shifts to authenticated;
grant update (start_time, end_time, day_off, location_id, note, updated_at) on public.shifts to authenticated;
create policy shifts_select on public.shifts for select to authenticated
  using (app.is_member(company_id));
create policy shifts_write on public.shifts for all to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'attendance.manage')
         and app.company_has_feature(company_id, 'full_attendance'))
  with check (app.has_staff_permission(company_id, employee_id, 'attendance.manage')
              and app.company_has_feature(company_id, 'full_attendance'));

grant select on public.shift_swap_requests to authenticated;
create policy shift_swaps_select on public.shift_swap_requests for select to authenticated
  using (app.is_own_staff_record(company_id, requester_id) or app.is_own_staff_record(company_id, colleague_id)
         or app.has_staff_permission(company_id, requester_id, 'attendance.view'));

grant select on public.attendance_breaks to authenticated;
create policy attendance_breaks_select on public.attendance_breaks for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));

grant select on public.attendance_corrections to authenticated;
create policy attendance_corrections_select on public.attendance_corrections for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));
