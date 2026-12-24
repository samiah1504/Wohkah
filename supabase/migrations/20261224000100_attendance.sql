-- =============================================================================
-- Phase 4 (stage 1): clock in and out at approved work locations.
--
-- Staff clock in and out from the staff portal. The phone sends its position
-- and GPS accuracy; the database decides. A clock-in or clock-out is accepted
-- only when the staff member is inside an approved work location's radius and
-- the reading is accurate enough (product owner, 2026-12-24: staff may only
-- clock in at their work location). Anyone who can't is recorded by hand by a
-- manager, and that record is marked as recorded by hand.
--
-- Location is read only at the moment of clocking in or out. Refused attempts
-- are not stored. Before the first clock-in the staff member accepts the
-- location notice; the acceptance and its version are kept.
--
-- Optional per business: a photo at clock-in and clock-out (private bucket).
--
-- Permissions: attendance.view (see attendance, branch-scoped) and
-- attendance.manage (record by hand, settings). Plan feature: gps_clock_in.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive, sort_order) values
  ('attendance.view', 'attendance', 'See staff attendance: who clocked in, when and where', false, 410),
  ('attendance.manage', 'attendance', 'Record attendance by hand, fix records and change attendance settings', true, 420);

insert into public.role_templates (system_key, permission_key) values
  ('owner', 'attendance.view'), ('owner', 'attendance.manage');

insert into public.role_permissions (company_id, role_id, permission_key)
select r.company_id, r.id, p.key
from public.roles r
cross join (values ('attendance.view'), ('attendance.manage')) as p(key)
where r.system_key = 'owner'
on conflict do nothing;

-- Work locations: clients can now set the map point and radius.
grant insert (latitude, longitude, radius_m) on public.work_locations to authenticated;
grant update (latitude, longitude, radius_m) on public.work_locations to authenticated;
alter table public.work_locations
  add constraint work_locations_point_check
    check ((latitude is null) = (longitude is null) and (latitude is null or radius_m is not null));

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.attendance_settings (
  company_id uuid primary key references public.companies (id) on delete cascade,
  require_photo boolean not null default false,
  -- Readings less accurate than this (metres) are refused.
  max_accuracy_m int not null default 100 check (max_accuracy_m between 20 and 500),
  updated_at timestamptz not null default now()
);

-- The location notice staff accept before their first clock-in.
create table public.attendance_notice_acceptances (
  company_id uuid not null,
  employee_id uuid not null,
  version int not null check (version > 0),
  accepted_at timestamptz not null default now(),
  primary key (employee_id, version),
  foreign key (company_id, employee_id) references public.employees (company_id, id)
);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  -- The day the work belongs to: the business's local date at clock-in.
  work_date date not null,
  clock_in_at timestamptz not null,
  clock_out_at timestamptz,
  in_location_id uuid,
  out_location_id uuid,
  status text not null default 'open' check (status in ('open', 'closed', 'missed_clock_out')),
  source text not null default 'clock' check (source in ('clock', 'manual')),
  flags text[] not null default '{}',
  in_photo_path text,
  out_photo_path text,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (employee_id, work_date),
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  foreign key (company_id, in_location_id) references public.work_locations (company_id, id),
  foreign key (company_id, out_location_id) references public.work_locations (company_id, id),
  check (clock_out_at is null or clock_out_at > clock_in_at),
  check ((status = 'closed') = (clock_out_at is not null))
);
create unique index attendance_one_open on public.attendance_records (employee_id) where status = 'open';
create index attendance_records_day_idx on public.attendance_records (company_id, work_date);

-- Every accepted clock action, with the position it was accepted at. Append-only.
create table public.attendance_events (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  employee_id uuid not null,
  record_id uuid not null,
  kind text not null check (kind in ('clock_in', 'clock_out', 'manual', 'auto_closed')),
  at timestamptz not null default now(),
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  accuracy_m numeric(7, 1),
  distance_m numeric(7, 1),
  location_id uuid,
  -- Sent by the phone so a retried request is counted once.
  request_id uuid unique,
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  photo_path text,
  actor_user_id uuid references auth.users (id) on delete set null default auth.uid(),
  foreign key (company_id, record_id) references public.attendance_records (company_id, id) on delete cascade
);
create index attendance_events_record_idx on public.attendance_events (record_id, at);

-- ---------------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------------
create function app.distance_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8
language sql
immutable
set search_path = ''
as $$
  -- Haversine distance on a sphere of radius 6,371,008.8 m.
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- The current version of the location notice text (bump when the text changes).
create function app.attendance_notice_version()
returns int language sql immutable set search_path = '' as $$ select 1 $$;

create function app.local_date(p_company uuid, p_at timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (p_at at time zone coalesce((select timezone from public.companies where id = p_company), 'Africa/Lagos'))::date;
$$;

create function app.can_see_attendance(p_company uuid, p_employee uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_own_staff_record(p_company, p_employee)
      or app.has_staff_permission(p_company, p_employee, 'attendance.view');
$$;
revoke all on function app.can_see_attendance(uuid, uuid) from public, anon;
grant execute on function app.can_see_attendance(uuid, uuid) to authenticated, service_role;

-- The signed-in person's own staff record in a business.
create function app.my_employee(p_company uuid)
returns public.employees
language sql
stable
security definer
set search_path = ''
as $$
  select e.* from public.employees e
  where e.company_id = p_company and e.member_id is not null
    and e.member_id = app.member_id_for(p_company);
$$;
revoke all on function app.my_employee(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- 4. The staff member's actions
-- ---------------------------------------------------------------------------
create function public.accept_location_notice(p_company uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
begin
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  insert into public.attendance_notice_acceptances (company_id, employee_id, version)
  values (p_company, v_emp.id, app.attendance_notice_version())
  on conflict do nothing;
end;
$$;

-- Clock in or out. Returns what was recorded. Raises a stable key when refused.
create function public.clock_attendance(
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
  v_loc record;
  v_record public.attendance_records;
  v_event public.attendance_events;
  v_now timestamptz := now();
  v_date date;
  v_flags text[] := '{}';
  v_in public.attendance_events;
begin
  if p_action not in ('in', 'out') then
    raise exception 'Unknown clock action' using errcode = '22023';
  end if;
  v_emp := app.my_employee(p_company);
  if v_emp.id is null then
    raise exception 'no_staff_record' using errcode = '42501';
  end if;
  -- One clock action at a time per staff member.
  perform 1 from public.employees where id = v_emp.id for update;

  -- A retried request returns what was recorded the first time.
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

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_accuracy is null or p_accuracy <= 0 then
    raise exception 'location_missing' using errcode = '22023';
  end if;
  select * into v_settings from public.attendance_settings where company_id = p_company;
  if p_accuracy > coalesce(v_settings.max_accuracy_m, 100) then
    raise exception 'location_not_accurate:%', round(p_accuracy) using errcode = '22023';
  end if;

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

  -- The nearest approved work location this staff member may use: any of the
  -- business's, unless both the location and the staff member belong to
  -- different branches.
  select w.id, w.name, w.radius_m,
         app.distance_m(p_lat, p_lng, w.latitude::float8, w.longitude::float8) as distance
  into v_loc
  from public.work_locations w
  where w.company_id = p_company and w.archived_at is null and w.latitude is not null
    and (w.branch_id is null or v_emp.branch_id is null or w.branch_id = v_emp.branch_id)
  order by 4
  limit 1;
  if v_loc.id is null then
    raise exception 'no_work_location' using errcode = '22023';
  end if;
  if v_loc.distance > v_loc.radius_m then
    raise exception 'not_at_work_location:%:%', round(v_loc.distance), v_loc.name using errcode = '22023';
  end if;
  if p_accuracy > v_loc.radius_m then
    v_flags := array_append(v_flags, 'low_accuracy');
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
    values (p_company, v_emp.id, v_date, v_now, v_loc.id, v_flags, p_photo_path, auth.uid())
    returning * into v_record;
  else
    if v_record.id is null then
      raise exception 'not_clocked_in' using errcode = '22023';
    end if;
    -- The same coordinates to the metre at both ends is unusual for a phone: flag for review.
    select * into v_in from public.attendance_events where record_id = v_record.id and kind = 'clock_in' limit 1;
    if v_in.id is not null and v_in.latitude = round(p_lat::numeric, 6) and v_in.longitude = round(p_lng::numeric, 6)
       and v_now - v_record.clock_in_at > interval '1 hour' then
      v_flags := array_append(v_flags, 'same_position');
    end if;
    if v_now - v_record.clock_in_at > interval '16 hours' then
      v_flags := array_append(v_flags, 'long_shift');
    end if;
    update public.attendance_records
    set clock_out_at = v_now, out_location_id = v_loc.id, status = 'closed',
        flags = (select array(select distinct unnest(flags || v_flags))),
        out_photo_path = p_photo_path, updated_at = v_now
    where id = v_record.id
    returning * into v_record;
  end if;

  insert into public.attendance_events (company_id, employee_id, record_id, kind, at, latitude, longitude,
                                        accuracy_m, distance_m, location_id, request_id, user_agent, photo_path)
  values (p_company, v_emp.id, v_record.id, case p_action when 'in' then 'clock_in' else 'clock_out' end,
          v_now, round(p_lat::numeric, 6), round(p_lng::numeric, 6), round(p_accuracy::numeric, 1),
          round(v_loc.distance::numeric, 1), v_loc.id, p_request_id, left(p_user_agent, 300), p_photo_path);

  return jsonb_build_object('record_id', v_record.id, 'action', p_action, 'at', v_now,
    'location', v_loc.name, 'distance_m', round(v_loc.distance), 'repeated', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Managers: record by hand (for anyone who couldn't clock in)
-- ---------------------------------------------------------------------------
create function public.record_attendance_manually(
  p_employee uuid, p_date date, p_in timestamptz, p_out timestamptz, p_note text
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
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'attendance.manage') then
    raise exception 'You don''t have access to this staff member''s attendance' using errcode = '42501';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_attendance' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'attendance_note_required' using errcode = '22023';
  end if;
  if p_in is null or p_date is null or p_in > now() or (p_out is not null and (p_out <= p_in or p_out > now())) then
    raise exception 'attendance_times_invalid' using errcode = '22023';
  end if;
  if p_out is not null and p_out - p_in > interval '24 hours' then
    raise exception 'attendance_times_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.attendance_records where employee_id = v_emp.id and work_date = p_date) then
    raise exception 'attendance_exists' using errcode = '23505';
  end if;
  if p_out is null and exists (select 1 from public.attendance_records where employee_id = v_emp.id and status = 'open') then
    raise exception 'already_clocked_in' using errcode = '22023';
  end if;
  insert into public.attendance_records (company_id, employee_id, work_date, clock_in_at, clock_out_at,
                                         status, source, note, created_by)
  values (v_emp.company_id, v_emp.id, p_date, p_in, p_out,
          case when p_out is null then 'open' else 'closed' end, 'manual', trim(p_note), auth.uid())
  returning id into v_id;
  insert into public.attendance_events (company_id, employee_id, record_id, kind, at)
  values (v_emp.company_id, v_emp.id, v_id, 'manual', now());
  return v_id;
end;
$$;

-- Records left open for 20 hours are closed as "missed clock-out" (hourly).
create function app.close_stale_attendance()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  with closed as (
    update public.attendance_records
    set status = 'missed_clock_out', flags = array_append(flags, 'missed_clock_out'), updated_at = now()
    where status = 'open' and clock_in_at < now() - interval '20 hours'
    returning id, company_id, employee_id
  )
  insert into public.attendance_events (company_id, employee_id, record_id, kind, actor_user_id)
  select company_id, employee_id, id, 'auto_closed', null from closed;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function app.close_stale_attendance() from public, anon, authenticated;
grant execute on function app.close_stale_attendance() to service_role;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.accept_location_notice(uuid)',
    'public.clock_attendance(uuid, text, float8, float8, float8, uuid, text, text)',
    'public.record_attendance_manually(uuid, date, timestamptz, timestamptz, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Storage: optional clock-in photos, {company}/{employee}/{file}
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('attendance-photos', 'attendance-photos', false, 2097152, array['image/jpeg', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$
      create policy attendance_photos_insert on storage.objects for insert to authenticated
      with check (
        bucket_id = 'attendance-photos'
        and app.is_own_staff_record(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
      )
    $p$;
    execute $p$
      create policy attendance_photos_select on storage.objects for select to authenticated
      using (
        bucket_id = 'attendance-photos'
        and app.can_see_attendance(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
      )
    $p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Row security and privileges (all writes go through the functions above)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['attendance_settings', 'attendance_notice_acceptances',
                           'attendance_records', 'attendance_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end;
$$;
create trigger audit after insert or update or delete on public.attendance_records
  for each row execute function app.audit_row();
create trigger audit after insert or update or delete on public.attendance_settings
  for each row execute function app.audit_row();
create trigger attendance_events_append_only before update or delete on public.attendance_events
  for each row execute function app.block_mutation();
create trigger attendance_notice_append_only before update or delete on public.attendance_notice_acceptances
  for each row execute function app.block_mutation();

grant select on public.attendance_settings to authenticated;
grant insert (company_id, require_photo, max_accuracy_m) on public.attendance_settings to authenticated;
grant update (require_photo, max_accuracy_m) on public.attendance_settings to authenticated;
create policy attendance_settings_select on public.attendance_settings for select to authenticated
  using (app.is_member(company_id));
create policy attendance_settings_insert on public.attendance_settings for insert to authenticated
  with check (app.has_company_permission(company_id, 'attendance.manage'));
create policy attendance_settings_update on public.attendance_settings for update to authenticated
  using (app.has_company_permission(company_id, 'attendance.manage'))
  with check (app.has_company_permission(company_id, 'attendance.manage'));

grant select on public.attendance_notice_acceptances to authenticated;
create policy attendance_notice_select on public.attendance_notice_acceptances for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));

-- People who may see attendance need the staff names it belongs to.
drop policy employees_select on public.employees;
create policy employees_select on public.employees for select to authenticated
  using (
    app.has_permission_for(company_id, 'staff.view', branch_id)
    or app.has_permission_for(company_id, 'attendance.view', branch_id)
    or member_id = (select app.member_id_for(company_id))
  );

grant select on public.attendance_records to authenticated;
create policy attendance_records_select on public.attendance_records for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));

grant select on public.attendance_events to authenticated;
create policy attendance_events_select on public.attendance_events for select to authenticated
  using (app.can_see_attendance(company_id, employee_id));

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('wohkah-close-stale-attendance', '41 * * * *',
                          'select app.close_stale_attendance()');
  end if;
end;
$$;
