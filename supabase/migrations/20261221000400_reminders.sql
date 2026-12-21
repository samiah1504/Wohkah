-- =============================================================================
-- Phase 3: reminders for new staff setup, forms, interviews and job openings.
--
-- ADR-0005 plans a queue and worker for background work (Phase 10). Until
-- that exists, reminders are written straight into `notifications` by one
-- idempotent SQL function, run every hour by pg_cron where available. Each
-- reminder has a dedupe key that includes the day it is about, so running the
-- function any number of times sends each reminder once. Emailing
-- notifications (`notifications.emailed_at`) is left to the worker.
--
-- Reminders (all in the business's time zone, active businesses only):
--  * setup items due tomorrow or overdue (once a day): the staff member for
--    their own items, people who manage staff for manager items;
--  * forms to fill in due tomorrow or overdue (once a day): the staff member;
--  * answers waiting for review for 2+ days (once): people who manage staff;
--  * interviews tomorrow: each interviewer;
--  * job openings closing tomorrow: people who manage hiring.
-- =============================================================================

-- Users holding a permission company-wide (the people reminders for managers go to).
create function app.users_with_permission(p_company uuid, p_key text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.user_id
  from public.company_members m
  join public.member_roles mr on mr.member_id = m.id and mr.scope_type = 'company'
  join public.role_permissions rp on rp.role_id = mr.role_id and rp.permission_key = p_key
  where m.company_id = p_company and m.status = 'active';
$$;
revoke all on function app.users_with_permission(uuid, text) from public, anon, authenticated;

create function app.send_due_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
  v_n int;
begin
  -- Today and tomorrow in each active business's own time zone.
  create temporary table if not exists _reminder_days (
    company_id uuid primary key, slug text, today date, tomorrow date
  ) on commit drop;
  truncate _reminder_days;
  insert into _reminder_days
  select c.id, c.slug,
         (now() at time zone coalesce(c.timezone, 'Africa/Lagos'))::date,
         (now() at time zone coalesce(c.timezone, 'Africa/Lagos'))::date + 1
  from public.companies c
  where c.status = 'active';

  -- 1. Setup items for the staff member.
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select i.company_id, m.user_id, 'setup_reminder',
         case when i.due_date < d.today then 'Overdue: ' else 'Due tomorrow: ' end || i.title,
         'Part of getting started at your new job.',
         '/w/' || d.slug || '/me?tab=setup',
         'setup-item:' || i.id || ':' || d.today
  from public.staff_setup_items i
  join _reminder_days d on d.company_id = i.company_id
  join public.staff_setups s on s.id = i.setup_id and s.status = 'in_progress'
  join public.employees e on e.id = i.employee_id
  join public.company_members m on m.id = e.member_id and m.status = 'active'
  where i.owner = 'staff' and i.status = 'pending'
    and i.due_date is not null and i.due_date <= d.tomorrow
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 2. Setup items for managers (one reminder per staff member per day).
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select x.company_id, u.user_id, 'setup_reminder',
         'New staff setup: ' || x.full_name,
         x.n || ' item' || case when x.n = 1 then '' else 's' end || ' due or overdue on their checklist.',
         '/w/' || x.slug || '/staff/' || x.employee_id || '?tab=setup',
         'setup-manager:' || x.employee_id || ':' || x.today
  from (
    select i.company_id, i.employee_id, e.full_name, d.slug, d.today, count(*) as n
    from public.staff_setup_items i
    join _reminder_days d on d.company_id = i.company_id
    join public.staff_setups s on s.id = i.setup_id and s.status = 'in_progress'
    join public.employees e on e.id = i.employee_id
    where i.owner = 'manager' and i.status in ('pending', 'submitted')
      and i.due_date is not null and i.due_date <= d.tomorrow
    group by i.company_id, i.employee_id, e.full_name, d.slug, d.today
  ) x
  cross join lateral app.users_with_permission(x.company_id, 'staff.manage') as u(user_id)
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 3. Forms to fill in.
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select a.company_id, m.user_id, 'form_reminder',
         case when a.due_date < d.today then 'Overdue: ' else 'Due tomorrow: ' end || a.form_name,
         'Please fill in this form in the staff portal.',
         '/w/' || d.slug || '/me/forms/' || a.id,
         'form-due:' || a.id || ':' || d.today
  from public.form_assignments a
  join _reminder_days d on d.company_id = a.company_id
  join public.employees e on e.id = a.employee_id
  join public.company_members m on m.id = e.member_id and m.status = 'active'
  where a.status in ('pending', 'returned')
    and a.due_date is not null and a.due_date <= d.tomorrow
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 4. Answers waiting for review for two days or more (once per form).
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select a.company_id, u.user_id, 'form_review_reminder',
         'Waiting for you: ' || a.form_name,
         e.full_name || ' sent their answers ' || (d.today - (a.submitted_at at time zone 'UTC')::date)
           || ' days ago.',
         '/w/' || d.slug || '/forms/sent/' || a.id,
         'form-review:' || a.id || ':' || a.submitted_at
  from public.form_assignments a
  join _reminder_days d on d.company_id = a.company_id
  join public.employees e on e.id = a.employee_id
  cross join lateral app.users_with_permission(a.company_id, 'staff.manage') as u(user_id)
  where a.status = 'submitted' and a.submitted_at < now() - interval '2 days'
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 5. Interviews tomorrow, for each interviewer.
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select i.company_id, m.user_id, 'interview_reminder',
         'Interview tomorrow: ' || ap.first_name || ' ' || ap.last_name,
         'For ' || o.title || coalesce(' · ' || i.location, '') || '.',
         '/w/' || d.slug || '/hiring/applicants/' || ap.id,
         'interview-tomorrow:' || i.id
  from public.interviews i
  join _reminder_days d on d.company_id = i.company_id
  join public.applicants ap on ap.id = i.applicant_id
  join public.job_openings o on o.id = ap.opening_id
  join public.companies c on c.id = i.company_id
  join public.company_members m
    on m.company_id = i.company_id and m.id = any (i.interviewer_member_ids) and m.status = 'active'
  where i.status = 'scheduled'
    and (i.scheduled_at at time zone coalesce(c.timezone, 'Africa/Lagos'))::date = d.tomorrow
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 6. Job openings closing tomorrow.
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select o.company_id, u.user_id, 'opening_reminder',
         'Applications close tomorrow: ' || o.title,
         'The application link stops working after tomorrow. Change the closing date to keep it open.',
         '/w/' || d.slug || '/hiring/openings/' || o.id,
         'opening-closes:' || o.id || ':' || o.closing_date
  from public.job_openings o
  join _reminder_days d on d.company_id = o.company_id
  cross join lateral app.users_with_permission(o.company_id, 'recruitment.manage') as u(user_id)
  where o.status = 'open' and o.closing_date = d.tomorrow
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  return v_count;
end;
$$;
revoke all on function app.send_due_reminders() from public, anon, authenticated;
grant execute on function app.send_due_reminders() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('wohkah-reminders', '23 * * * *', 'select app.send_due_reminders()');
  end if;
end;
$$;
