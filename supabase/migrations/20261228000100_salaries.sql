-- =============================================================================
-- Phase 5 (part 2): salaries.
--
-- Decisions (product owner, 2026-12-28):
--   * Free: each person's monthly salary made of pay items, the month's salary
--     list with the total bill (prepared and confirmed), and recording who has
--     been paid.
--   * Starter (full_salaries, salary_advances, salary_slips): one-off bonuses
--     and deductions, salary advances repaid from salary, salary slips in the
--     staff portal, salary reports, the payment list download.
--   * Growth (advanced_salaries): salary runs per branch, unpaid-leave and
--     lateness deductions from leave and attendance, month comparisons, and an
--     optional second approver.
--   * PAYE, pension and NHF are NOT calculated: each business enters the amounts
--     it already uses as fixed deductions. The rules engine (ADR-0004) is added
--     once figures are confirmed by a payroll professional.
--   * Prepared by people with salaries.manage; approved and locked by people with
--     salaries.approve (Owner by default; one person may do both).
--   * WOHKAH never sends money. Payments are records of what the business paid.
--
-- Money is integer kobo (bigint). Rounding: a daily rate and the deductions
-- made from it are rounded to the nearest kobo, halves away from zero
-- (round()), once per line. Every line keeps an explanation.
--
-- A salary run snapshots every line when it is calculated; locking makes the run
-- and its lines immutable (trigger), so later changes to salaries, items, leave
-- or attendance never change a locked run.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Permissions
-- ---------------------------------------------------------------------------
update public.permissions set description = 'See staff salaries, salary runs, payments and salary slips'
where key = 'salaries.view';

insert into public.permissions (key, module, description, is_sensitive, sort_order) values
  ('salaries.manage', 'salaries', 'Set salaries, prepare salary runs, bonuses, deductions, advances and payments', true, 402),
  ('salaries.approve', 'salaries', 'Approve and lock salary runs', true, 404);

insert into public.role_templates (system_key, permission_key) values
  ('owner', 'salaries.manage'), ('owner', 'salaries.approve');

insert into public.role_permissions (company_id, role_id, permission_key)
select r.company_id, r.id, p.key
from public.roles r
cross join (values ('salaries.manage'), ('salaries.approve')) as p(key)
where r.system_key = 'owner'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Pay items, salaries and settings
-- ---------------------------------------------------------------------------
create table public.salary_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('earning', 'deduction')),
  -- Marks the business-entered PAYE, pension and NHF lines (not calculated by WOHKAH).
  statutory text check (statutory is null or statutory in ('paye', 'pension', 'nhf')),
  sort_order int not null default 100,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index salary_items_name_uniq on public.salary_items (company_id, lower(name))
  where archived_at is null;

-- A staff member's monthly salary from a month on (effective-dated versions).
create table public.staff_salaries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  effective_from date not null check (extract(day from effective_from) = 1),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (employee_id, effective_from),
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete cascade
);

create table public.staff_salary_lines (
  salary_id uuid not null,
  company_id uuid not null,
  item_id uuid not null,
  amount_kobo bigint not null check (amount_kobo > 0 and amount_kobo <= 100000000000),
  primary key (salary_id, item_id),
  foreign key (company_id, salary_id) references public.staff_salaries (company_id, id) on delete cascade,
  foreign key (company_id, item_id) references public.salary_items (company_id, id)
);

create table public.salary_settings (
  company_id uuid primary key references public.companies (id) on delete cascade,
  pay_day int check (pay_day is null or pay_day between 1 and 31),
  -- Growth plan and above:
  require_second_approval boolean not null default false,
  deduct_unpaid_leave boolean not null default true,
  lateness_deduction_kobo bigint not null default 0 check (lateness_deduction_kobo between 0 and 100000000),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. One-off changes and advances (Starter)
-- ---------------------------------------------------------------------------
create table public.salary_adjustments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  period date not null check (extract(day from period) = 1),
  kind text not null check (kind in ('earning', 'deduction')),
  label text not null check (char_length(trim(label)) between 1 and 60),
  amount_kobo bigint not null check (amount_kobo > 0 and amount_kobo <= 100000000000),
  note text check (note is null or char_length(note) <= 300),
  -- Set when a locked run includes it; then it can't be removed.
  run_id uuid,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, employee_id) references public.employees (company_id, id)
);
create index salary_adjustments_period_idx on public.salary_adjustments (company_id, period);

create table public.salary_advances (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  amount_kobo bigint not null check (amount_kobo > 0 and amount_kobo <= 100000000000),
  monthly_kobo bigint not null check (monthly_kobo > 0),
  first_period date not null check (extract(day from first_period) = 1),
  given_on date not null,
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'active' check (status in ('active', 'repaid', 'stopped')),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, employee_id) references public.employees (company_id, id),
  check (monthly_kobo <= amount_kobo)
);

-- ---------------------------------------------------------------------------
-- 4. Salary runs
-- ---------------------------------------------------------------------------
create table public.salary_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  -- null = the whole business; a branch only on Growth and above.
  branch_id uuid,
  status text not null default 'draft' check (status in ('draft', 'awaiting_second_approval', 'locked')),
  staff_count int not null default 0,
  gross_kobo bigint not null default 0,
  deductions_kobo bigint not null default 0,
  net_kobo bigint not null default 0,
  calculated_at timestamptz,
  prepared_by uuid references auth.users (id) on delete set null default auth.uid(),
  first_approved_by uuid references auth.users (id) on delete set null,
  first_approved_at timestamptz,
  locked_by uuid references auth.users (id) on delete set null,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, branch_id) references public.branches (company_id, id)
);
create unique index salary_runs_one_per_scope on public.salary_runs
  (company_id, period, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.salary_run_staff (
  run_id uuid not null,
  company_id uuid not null,
  employee_id uuid not null,
  full_name text not null,
  job_title text,
  branch_id uuid,
  gross_kobo bigint not null,
  deductions_kobo bigint not null,
  net_kobo bigint not null,
  primary key (run_id, employee_id),
  foreign key (company_id, run_id) references public.salary_runs (company_id, id) on delete cascade,
  foreign key (company_id, employee_id) references public.employees (company_id, id)
);
create index salary_run_staff_employee_idx on public.salary_run_staff (employee_id);

create table public.salary_run_lines (
  id bigint generated always as identity primary key,
  run_id uuid not null,
  company_id uuid not null,
  employee_id uuid not null,
  kind text not null check (kind in ('earning', 'deduction')),
  label text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  source text not null check (source in ('salary', 'adjustment', 'advance', 'unpaid_leave', 'lateness')),
  source_id uuid,
  statutory text,
  explanation text not null,
  sort_order int not null default 0,
  foreign key (run_id, employee_id) references public.salary_run_staff (run_id, employee_id) on delete cascade
);
create index salary_run_lines_run_idx on public.salary_run_lines (run_id, employee_id);
create index salary_run_lines_source_idx on public.salary_run_lines (source_id) where source_id is not null;

create table public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  run_id uuid not null,
  employee_id uuid not null,
  amount_kobo bigint not null check (amount_kobo >= 0),
  paid_on date not null,
  method text not null check (method in ('bank_transfer', 'cash', 'other')),
  reference text check (reference is null or char_length(reference) <= 100),
  recorded_by uuid references auth.users (id) on delete set null default auth.uid(),
  recorded_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text check (void_reason is null or char_length(void_reason) <= 300),
  foreign key (run_id, employee_id) references public.salary_run_staff (run_id, employee_id),
  foreign key (company_id, run_id) references public.salary_runs (company_id, id)
);
create unique index salary_payments_one_active on public.salary_payments (run_id, employee_id)
  where voided_at is null;

-- ---------------------------------------------------------------------------
-- 5. Locked runs are immutable
-- ---------------------------------------------------------------------------
create function app.salary_run_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  if tg_table_name = 'salary_runs' then
    if old.status = 'locked' then
      raise exception 'salary_run_locked' using errcode = '42501';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select status into v_status from public.salary_runs
  where id = case when tg_op = 'INSERT' then new.run_id else old.run_id end;
  if v_status = 'locked' then
    raise exception 'salary_run_locked' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger salary_runs_guard before update or delete on public.salary_runs
  for each row execute function app.salary_run_guard();
create trigger salary_run_staff_guard before insert or update or delete on public.salary_run_staff
  for each row execute function app.salary_run_guard();
create trigger salary_run_lines_guard before insert or update or delete on public.salary_run_lines
  for each row execute function app.salary_run_guard();

-- ---------------------------------------------------------------------------
-- 6. Starting pay items for every business
-- ---------------------------------------------------------------------------
create function app.seed_salary_items(p_company uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.salary_items (company_id, name, kind, statutory, sort_order)
  select p_company, t.name, t.kind, t.statutory, t.sort
  from (values
    ('Basic salary', 'earning', null, 1),
    ('Housing allowance', 'earning', null, 2),
    ('Transport allowance', 'earning', null, 3),
    ('PAYE tax', 'deduction', 'paye', 11),
    ('Pension (staff share)', 'deduction', 'pension', 12),
    ('NHF', 'deduction', 'nhf', 13)
  ) as t(name, kind, statutory, sort)
  where not exists (select 1 from public.salary_items where company_id = p_company);
$$;
revoke all on function app.seed_salary_items(uuid) from public, anon, authenticated;

create function app.companies_seed_salary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_salary_items(new.id);
  return new;
end;
$$;
create trigger seed_salary_items after insert on public.companies
  for each row execute function app.companies_seed_salary();

select app.seed_salary_items(id) from public.companies;

-- ---------------------------------------------------------------------------
-- 7. Helpers
-- ---------------------------------------------------------------------------
create function app.naira(p_kobo bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₦' || to_char(p_kobo / 100.0, 'FM999,999,999,990.00');
$$;

create function app.notify_salary(
  p_company uuid, p_employee uuid, p_title text, p_body text, p_path text, p_dedupe text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (company_id, user_id, kind, title, body, link, dedupe_key)
  select p_company, m.user_id, 'salary', p_title, p_body,
         '/w/' || (select slug from public.companies where id = p_company) || p_path, p_dedupe
  from public.employees e join public.company_members m on m.id = e.member_id and m.status = 'active'
  where e.id = p_employee
  on conflict do nothing;
$$;
revoke all on function app.notify_salary(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- What has been repaid on an advance, from locked runs only.
create function app.advance_repaid(p_advance uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(l.amount_kobo), 0)::bigint
  from public.salary_run_lines l join public.salary_runs r on r.id = l.run_id
  where l.source = 'advance' and l.source_id = p_advance and r.status = 'locked';
$$;
revoke all on function app.advance_repaid(uuid) from public, anon, authenticated;

-- May the caller act on salaries for this run's scope?
create function app.can_salary_scope(p_company uuid, p_branch uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_branch is null then app.has_company_permission(p_company, p_key)
              else app.has_permission_for(p_company, p_key, p_branch) end;
$$;
revoke all on function app.can_salary_scope(uuid, uuid, text) from public, anon;
grant execute on function app.can_salary_scope(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Setting a salary
-- ---------------------------------------------------------------------------
-- p_lines: [{"item_id": uuid, "amount_kobo": int}, ...]. Replaces the version that
-- starts in the same month. Runs already calculated keep their snapshot.
create function public.set_staff_salary(p_employee uuid, p_from date, p_lines jsonb, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_from date := date_trunc('month', p_from)::date;
  v_id uuid;
  v_line jsonb;
  v_earnings bigint := 0;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_emp.company_id, 'basic_salaries') then
    raise exception 'feature_not_in_plan:basic_salaries' using errcode = 'P0001';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_salary' using errcode = '42501';
  end if;
  if p_from is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0
     or jsonb_array_length(p_lines) > 30 then
    raise exception 'salary_lines_invalid' using errcode = '22023';
  end if;
  insert into public.staff_salaries (company_id, employee_id, effective_from, note)
  values (v_emp.company_id, v_emp.id, v_from, nullif(trim(coalesce(p_note, '')), ''))
  on conflict (employee_id, effective_from) do update
    set note = excluded.note, created_by = auth.uid(), created_at = now()
  returning id into v_id;
  delete from public.staff_salary_lines where salary_id = v_id;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if not exists (
      select 1 from public.salary_items
      where id = (v_line ->> 'item_id')::uuid and company_id = v_emp.company_id and archived_at is null
    ) or (v_line ->> 'amount_kobo')::bigint is null or (v_line ->> 'amount_kobo')::bigint <= 0 then
      raise exception 'salary_lines_invalid' using errcode = '22023';
    end if;
    insert into public.staff_salary_lines (salary_id, company_id, item_id, amount_kobo)
    values (v_id, v_emp.company_id, (v_line ->> 'item_id')::uuid, (v_line ->> 'amount_kobo')::bigint)
    on conflict (salary_id, item_id) do update set amount_kobo = excluded.amount_kobo;
    if (select kind from public.salary_items where id = (v_line ->> 'item_id')::uuid) = 'earning' then
      v_earnings := v_earnings + (v_line ->> 'amount_kobo')::bigint;
    end if;
  end loop;
  if v_earnings = 0 then
    raise exception 'salary_needs_earning' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

-- The salary in force for each person in a month (people the caller may see).
create function public.staff_salaries_for(p_company uuid, p_period date)
returns table (employee_id uuid, salary_id uuid, effective_from date, item_id uuid, amount_kobo bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.employee_id, s.id, s.effective_from, l.item_id, l.amount_kobo
  from public.staff_salaries s
  join public.staff_salary_lines l on l.salary_id = s.id
  where s.company_id = p_company
    and s.effective_from = (
      select max(x.effective_from) from public.staff_salaries x
      where x.employee_id = s.employee_id and x.effective_from <= date_trunc('month', p_period)::date
    )
    and app.has_staff_permission(p_company, s.employee_id, 'salaries.view');
$$;

-- ---------------------------------------------------------------------------
-- 9. Calculating a run
-- ---------------------------------------------------------------------------
create function app.calculate_salary_run(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
  v_end date;
  v_full boolean;
  v_advanced boolean;
  v_set public.salary_settings;
  e record;
  v_salary uuid;
  v_base bigint;
  v_days int;
  v_daily numeric;
  v_unpaid numeric;
  v_late int;
  a record;
  v_left bigint;
  v_take bigint;
begin
  select * into v_run from public.salary_runs where id = p_run for update;
  if v_run.status <> 'draft' then
    raise exception 'salary_run_not_draft' using errcode = '22023';
  end if;
  v_end := (v_run.period + interval '1 month - 1 day')::date;
  v_full := app.company_has_feature(v_run.company_id, 'full_salaries');
  v_advanced := app.company_has_feature(v_run.company_id, 'advanced_salaries');
  select * into v_set from public.salary_settings where company_id = v_run.company_id;

  delete from public.salary_run_staff where run_id = v_run.id;

  for e in
    select x.id, x.full_name, x.job_title, x.branch_id
    from public.employees x
    where x.company_id = v_run.company_id
      and x.status in ('active', 'onboarding', 'on_leave')
      and (v_run.branch_id is null or x.branch_id = v_run.branch_id)
      and (x.start_date is null or x.start_date <= v_end)
    order by x.full_name
  loop
    select s.id into v_salary from public.staff_salaries s
    where s.employee_id = e.id and s.effective_from <= v_run.period
    order by s.effective_from desc limit 1;
    if v_salary is null then
      continue;
    end if;
    insert into public.salary_run_staff (run_id, company_id, employee_id, full_name, job_title, branch_id,
                                         gross_kobo, deductions_kobo, net_kobo)
    values (v_run.id, v_run.company_id, e.id, e.full_name, e.job_title, e.branch_id, 0, 0, 0);

    insert into public.salary_run_lines (run_id, company_id, employee_id, kind, label, amount_kobo, source,
                                         source_id, statutory, explanation, sort_order)
    select v_run.id, v_run.company_id, e.id, i.kind, i.name, l.amount_kobo, 'salary', i.id, i.statutory,
           case when i.statutory is not null
                then 'Amount entered by the business (not calculated by WOHKAH)'
                else 'Monthly salary from ' || to_char(s.effective_from, 'FMMonth YYYY') end,
           i.sort_order
    from public.staff_salary_lines l
    join public.staff_salaries s on s.id = l.salary_id
    join public.salary_items i on i.id = l.item_id
    where l.salary_id = v_salary;

    if v_full then
      insert into public.salary_run_lines (run_id, company_id, employee_id, kind, label, amount_kobo, source,
                                           source_id, explanation, sort_order)
      select v_run.id, v_run.company_id, e.id, a2.kind, a2.label, a2.amount_kobo, 'adjustment', a2.id,
             coalesce('One-off: ' || a2.note, 'One-off for ' || to_char(v_run.period, 'FMMonth YYYY')), 50
      from public.salary_adjustments a2
      where a2.employee_id = e.id and a2.period = v_run.period and a2.run_id is null;
    end if;

    if app.company_has_feature(v_run.company_id, 'salary_advances') then
      for a in select * from public.salary_advances
               where employee_id = e.id and status = 'active' and first_period <= v_run.period loop
        v_left := a.amount_kobo - app.advance_repaid(a.id);
        v_take := least(a.monthly_kobo, v_left);
        if v_take > 0 then
          insert into public.salary_run_lines (run_id, company_id, employee_id, kind, label, amount_kobo, source,
                                               source_id, explanation, sort_order)
          values (v_run.id, v_run.company_id, e.id, 'deduction', 'Salary advance repayment', v_take, 'advance', a.id,
                  'Advance of ' || app.naira(a.amount_kobo) || ' given ' || to_char(a.given_on, 'FMDD Mon YYYY')
                    || '; ' || app.naira(v_left - v_take) || ' left after this month', 60);
        end if;
      end loop;
    end if;

    if v_advanced then
      -- Daily rate: the salary's earnings divided by the person's working days that month.
      select coalesce(sum(l.amount_kobo), 0) into v_base
      from public.staff_salary_lines l join public.salary_items i on i.id = l.item_id
      where l.salary_id = v_salary and i.kind = 'earning';
      select count(*) into v_days
      from generate_series(v_run.period, v_end, interval '1 day') d
      cross join lateral app.expected_day(e.id, d::date) x
      where x.scheduled;
      v_daily := case when v_days > 0 then v_base::numeric / v_days else 0 end;

      if coalesce(v_set.deduct_unpaid_leave, true) and v_days > 0 then
        select coalesce(sum(app.leave_days(e.id, greatest(r.start_date, v_run.period),
                                           least(r.end_date, v_end), r.half_day)), 0)
        into v_unpaid
        from public.leave_requests r join public.leave_types t on t.id = r.leave_type_id
        where r.employee_id = e.id and r.status = 'approved' and not t.paid
          and r.start_date <= v_end and r.end_date >= v_run.period;
        if v_unpaid > 0 and round(v_daily * v_unpaid) > 0 then
          insert into public.salary_run_lines (run_id, company_id, employee_id, kind, label, amount_kobo, source,
                                               explanation, sort_order)
          values (v_run.id, v_run.company_id, e.id, 'deduction', 'Unpaid leave', round(v_daily * v_unpaid)::bigint,
                  'unpaid_leave',
                  v_unpaid || ' day' || case when v_unpaid = 1 then '' else 's' end || ' × daily rate '
                    || app.naira(round(v_daily)::bigint) || ' (' || app.naira(v_base) || ' ÷ ' || v_days
                    || ' working days)', 70);
        end if;
      end if;

      if coalesce(v_set.lateness_deduction_kobo, 0) > 0 then
        select count(*) into v_late from public.attendance_records ar
        where ar.employee_id = e.id and ar.work_date between v_run.period and v_end and 'late' = any (ar.flags);
        if v_late > 0 then
          insert into public.salary_run_lines (run_id, company_id, employee_id, kind, label, amount_kobo, source,
                                               explanation, sort_order)
          values (v_run.id, v_run.company_id, e.id, 'deduction', 'Late arrivals',
                  v_late * v_set.lateness_deduction_kobo, 'lateness',
                  v_late || ' late arrival' || case when v_late = 1 then '' else 's' end || ' × '
                    || app.naira(v_set.lateness_deduction_kobo), 71);
        end if;
      end if;
    end if;

    update public.salary_run_staff st
    set gross_kobo = t.g, deductions_kobo = t.d, net_kobo = t.g - t.d
    from (
      select coalesce(sum(amount_kobo) filter (where kind = 'earning'), 0) as g,
             coalesce(sum(amount_kobo) filter (where kind = 'deduction'), 0) as d
      from public.salary_run_lines where run_id = v_run.id and employee_id = e.id
    ) t
    where st.run_id = v_run.id and st.employee_id = e.id;
  end loop;

  update public.salary_runs r
  set staff_count = t.n, gross_kobo = t.g, deductions_kobo = t.d, net_kobo = t.net, calculated_at = now()
  from (
    select count(*)::int as n, coalesce(sum(gross_kobo), 0) as g, coalesce(sum(deductions_kobo), 0) as d,
           coalesce(sum(net_kobo), 0) as net
    from public.salary_run_staff where run_id = v_run.id
  ) t
  where r.id = v_run.id;
end;
$$;
revoke all on function app.calculate_salary_run(uuid) from public, anon, authenticated;

create function public.create_salary_run(p_company uuid, p_period date, p_branch uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period date := date_trunc('month', p_period)::date;
  v_id uuid;
begin
  if not app.can_salary_scope(p_company, p_branch, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if not app.company_has_feature(p_company, 'basic_salaries') then
    raise exception 'feature_not_in_plan:basic_salaries' using errcode = 'P0001';
  end if;
  if p_branch is not null and not app.company_has_feature(p_company, 'advanced_salaries') then
    raise exception 'feature_not_in_plan:advanced_salaries' using errcode = 'P0001';
  end if;
  if p_period is null or v_period > date_trunc('month', app.local_date(p_company, now()) + 62)::date
     or v_period < '2000-01-01' then
    raise exception 'salary_period_invalid' using errcode = '22023';
  end if;
  if p_branch is not null and not exists (select 1 from public.branches where id = p_branch and company_id = p_company) then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  -- A month is run either for the whole business or branch by branch, never both.
  if exists (
    select 1 from public.salary_runs
    where company_id = p_company and period = v_period
      and (branch_id is not distinct from p_branch or branch_id is null or p_branch is null)
  ) then
    raise exception 'salary_run_exists' using errcode = '23505';
  end if;
  insert into public.salary_runs (company_id, period, branch_id)
  values (p_company, v_period, p_branch)
  returning id into v_id;
  perform app.calculate_salary_run(v_id);
  return v_id;
end;
$$;

create function public.recalculate_salary_run(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
begin
  select * into v_run from public.salary_runs where id = p_run;
  if v_run.id is null or not app.can_salary_scope(v_run.company_id, v_run.branch_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  perform app.calculate_salary_run(v_run.id);
end;
$$;

create function public.delete_salary_run(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
begin
  select * into v_run from public.salary_runs where id = p_run for update;
  if v_run.id is null or not app.can_salary_scope(v_run.company_id, v_run.branch_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_run.status = 'locked' then
    raise exception 'salary_run_locked' using errcode = '42501';
  end if;
  delete from public.salary_runs where id = v_run.id;
end;
$$;

-- Approve. With a second approver required (Growth), the first approval waits for a
-- different person; otherwise the run is locked straight away.
create function public.approve_salary_run(p_run uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
  v_second boolean;
  e record;
  v_month text;
begin
  select * into v_run from public.salary_runs where id = p_run for update;
  if v_run.id is null or not app.can_salary_scope(v_run.company_id, v_run.branch_id, 'salaries.approve') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_run.status = 'locked' then
    raise exception 'salary_run_locked' using errcode = '42501';
  end if;
  if v_run.staff_count = 0 then
    raise exception 'salary_run_empty' using errcode = '22023';
  end if;
  if exists (select 1 from public.salary_run_staff where run_id = v_run.id and net_kobo < 0) then
    raise exception 'salary_negative_net' using errcode = '22023';
  end if;
  v_second := app.company_has_feature(v_run.company_id, 'advanced_salaries')
    and coalesce((select require_second_approval from public.salary_settings where company_id = v_run.company_id), false);
  if v_run.status = 'draft' and v_second then
    update public.salary_runs
    set status = 'awaiting_second_approval', first_approved_by = auth.uid(), first_approved_at = now()
    where id = v_run.id;
    return 'awaiting_second_approval';
  end if;
  if v_run.status = 'awaiting_second_approval' and v_run.first_approved_by = auth.uid() then
    raise exception 'salary_second_approver' using errcode = '42501';
  end if;
  update public.salary_adjustments a set run_id = v_run.id
  from public.salary_run_lines l
  where l.run_id = v_run.id and l.source = 'adjustment' and l.source_id = a.id;
  update public.salary_runs set status = 'locked', locked_by = auth.uid(), locked_at = now() where id = v_run.id;
  -- Advances fully repaid by this run.
  update public.salary_advances a set status = 'repaid'
  where a.status = 'active' and a.company_id = v_run.company_id and app.advance_repaid(a.id) >= a.amount_kobo;
  if app.company_has_feature(v_run.company_id, 'salary_slips') then
    v_month := to_char(v_run.period, 'FMMonth YYYY');
    for e in select employee_id from public.salary_run_staff where run_id = v_run.id loop
      perform app.notify_salary(v_run.company_id, e.employee_id, 'Salary slip ready',
        'Your salary slip for ' || v_month || ' is ready.', '/salaries/slips',
        'salary:' || v_run.id || ':' || e.employee_id || ':slip');
    end loop;
  end if;
  return 'locked';
end;
$$;

-- Send a run waiting for a second approval back to draft.
create function public.return_salary_run(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
begin
  select * into v_run from public.salary_runs where id = p_run for update;
  if v_run.id is null or not app.can_salary_scope(v_run.company_id, v_run.branch_id, 'salaries.approve') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_run.status <> 'awaiting_second_approval' then
    raise exception 'salary_run_not_waiting' using errcode = '22023';
  end if;
  update public.salary_runs set status = 'draft', first_approved_by = null, first_approved_at = null
  where id = v_run.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Payments (records of what the business paid; WOHKAH sends no money)
-- ---------------------------------------------------------------------------
create function public.record_salary_payment(
  p_run uuid, p_employee uuid, p_paid_on date, p_method text, p_reference text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
  v_staff public.salary_run_staff;
  v_id uuid;
begin
  select * into v_run from public.salary_runs where id = p_run;
  if v_run.id is null or not app.has_staff_permission(v_run.company_id, p_employee, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_run.status <> 'locked' then
    raise exception 'salary_run_not_locked' using errcode = '22023';
  end if;
  select * into v_staff from public.salary_run_staff where run_id = v_run.id and employee_id = p_employee;
  if v_staff.employee_id is null then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if p_method not in ('bank_transfer', 'cash', 'other') or p_paid_on is null
     or p_paid_on > app.local_date(v_run.company_id, now()) + 1 then
    raise exception 'salary_payment_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.salary_payments where run_id = v_run.id and employee_id = p_employee
             and voided_at is null) then
    raise exception 'salary_already_paid' using errcode = '23505';
  end if;
  insert into public.salary_payments (company_id, run_id, employee_id, amount_kobo, paid_on, method, reference)
  values (v_run.company_id, v_run.id, p_employee, greatest(v_staff.net_kobo, 0), p_paid_on, p_method,
          nullif(trim(coalesce(p_reference, '')), ''))
  returning id into v_id;
  perform app.notify_salary(v_run.company_id, p_employee, 'Salary payment recorded',
    'Your business recorded your ' || to_char(v_run.period, 'FMMonth YYYY') || ' salary of '
      || app.naira(greatest(v_staff.net_kobo, 0)) || ' as paid on ' || to_char(p_paid_on, 'FMDD Mon YYYY') || '.',
    '/salaries/payments', 'salary:' || v_id || ':paid');
  return v_id;
end;
$$;

create function public.void_salary_payment(p_payment uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.salary_payments;
begin
  select * into v_pay from public.salary_payments where id = p_payment for update;
  if v_pay.id is null or not app.has_staff_permission(v_pay.company_id, v_pay.employee_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_pay.voided_at is not null then
    raise exception 'salary_payment_voided' using errcode = '22023';
  end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'salary_reason_required' using errcode = '22023';
  end if;
  update public.salary_payments
  set voided_at = now(), voided_by = auth.uid(), void_reason = left(trim(p_reason), 300)
  where id = v_pay.id;
end;
$$;

-- Names, bank details and amounts for paying a locked run from the business's own bank app.
create function public.salary_payment_list(p_run uuid)
returns table (employee_id uuid, full_name text, bank_name text, bank_account_number text,
               bank_account_name text, net_kobo bigint, paid boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_run public.salary_runs;
begin
  select * into v_run from public.salary_runs where id = p_run;
  if v_run.id is null or not app.can_salary_scope(v_run.company_id, v_run.branch_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_run.company_id, 'full_salaries') then
    raise exception 'feature_not_in_plan:full_salaries' using errcode = 'P0001';
  end if;
  if v_run.status <> 'locked' then
    raise exception 'salary_run_not_locked' using errcode = '22023';
  end if;
  return query
  select s.employee_id, s.full_name, p.bank_name, p.bank_account_number, p.bank_account_name, s.net_kobo,
         exists (select 1 from public.salary_payments y where y.run_id = s.run_id and y.employee_id = s.employee_id
                 and y.voided_at is null)
  from public.salary_run_staff s
  left join public.employee_private p on p.employee_id = s.employee_id
  where s.run_id = v_run.id
  order by s.full_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Bonuses, deductions and advances (Starter)
-- ---------------------------------------------------------------------------
create function public.add_salary_adjustment(
  p_employee uuid, p_period date, p_kind text, p_label text, p_amount_kobo bigint, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_period date := date_trunc('month', p_period)::date;
  v_id uuid;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_emp.company_id, 'full_salaries') then
    raise exception 'feature_not_in_plan:full_salaries' using errcode = 'P0001';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_salary' using errcode = '42501';
  end if;
  if p_kind not in ('earning', 'deduction') or nullif(trim(coalesce(p_label, '')), '') is null
     or p_amount_kobo is null or p_amount_kobo <= 0 or p_period is null then
    raise exception 'salary_adjustment_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.salary_runs r where r.company_id = v_emp.company_id and r.period = v_period
             and r.status = 'locked' and (r.branch_id is null or r.branch_id = v_emp.branch_id)) then
    raise exception 'salary_month_locked' using errcode = '22023';
  end if;
  insert into public.salary_adjustments (company_id, employee_id, period, kind, label, amount_kobo, note)
  values (v_emp.company_id, v_emp.id, v_period, p_kind, left(trim(p_label), 60), p_amount_kobo,
          nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.remove_salary_adjustment(p_adjustment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adj public.salary_adjustments;
begin
  select * into v_adj from public.salary_adjustments where id = p_adjustment for update;
  if v_adj.id is null or not app.has_staff_permission(v_adj.company_id, v_adj.employee_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_adj.run_id is not null then
    raise exception 'salary_month_locked' using errcode = '22023';
  end if;
  delete from public.salary_adjustments where id = v_adj.id;
end;
$$;

create function public.add_salary_advance(
  p_employee uuid, p_amount_kobo bigint, p_monthly_kobo bigint, p_first_period date, p_given_on date, p_note text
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
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_emp.company_id, 'salary_advances') then
    raise exception 'feature_not_in_plan:salary_advances' using errcode = 'P0001';
  end if;
  if app.is_own_staff_record(v_emp.company_id, v_emp.id) then
    raise exception 'own_salary' using errcode = '42501';
  end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 or p_monthly_kobo is null or p_monthly_kobo <= 0
     or p_monthly_kobo > p_amount_kobo or p_first_period is null or p_given_on is null then
    raise exception 'salary_advance_invalid' using errcode = '22023';
  end if;
  insert into public.salary_advances (company_id, employee_id, amount_kobo, monthly_kobo, first_period, given_on, note)
  values (v_emp.company_id, v_emp.id, p_amount_kobo, p_monthly_kobo, date_trunc('month', p_first_period)::date,
          p_given_on, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.stop_salary_advance(p_advance uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adv public.salary_advances;
begin
  select * into v_adv from public.salary_advances where id = p_advance for update;
  if v_adv.id is null or not app.has_staff_permission(v_adv.company_id, v_adv.employee_id, 'salaries.manage') then
    raise exception 'salary_not_found' using errcode = '42501';
  end if;
  if v_adv.status <> 'active' then
    raise exception 'salary_advance_not_active' using errcode = '22023';
  end if;
  update public.salary_advances set status = 'stopped' where id = v_adv.id;
end;
$$;

-- Advances with what's been repaid (people the caller may see).
create function public.salary_advances_for(p_company uuid)
returns table (id uuid, employee_id uuid, amount_kobo bigint, monthly_kobo bigint, first_period date,
               given_on date, note text, status text, repaid_kobo bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.employee_id, a.amount_kobo, a.monthly_kobo, a.first_period, a.given_on, a.note, a.status,
         app.advance_repaid(a.id)
  from public.salary_advances a
  where a.company_id = p_company
    and (app.has_staff_permission(p_company, a.employee_id, 'salaries.view')
         or app.is_own_staff_record(p_company, a.employee_id))
  order by a.given_on desc;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.set_staff_salary(uuid, date, jsonb, text)',
    'public.staff_salaries_for(uuid, date)',
    'public.create_salary_run(uuid, date, uuid)',
    'public.recalculate_salary_run(uuid)',
    'public.delete_salary_run(uuid)',
    'public.approve_salary_run(uuid)',
    'public.return_salary_run(uuid)',
    'public.record_salary_payment(uuid, uuid, date, text, text)',
    'public.void_salary_payment(uuid, text)',
    'public.salary_payment_list(uuid)',
    'public.add_salary_adjustment(uuid, date, text, text, bigint, text)',
    'public.remove_salary_adjustment(uuid)',
    'public.add_salary_advance(uuid, bigint, bigint, date, date, text)',
    'public.stop_salary_advance(uuid)',
    'public.salary_advances_for(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 12. Row security and privileges
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['salary_items', 'staff_salaries', 'staff_salary_lines', 'salary_settings',
                           'salary_adjustments', 'salary_advances', 'salary_runs', 'salary_run_staff',
                           'salary_run_lines', 'salary_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
  -- Run lines and run staff are snapshots; audit the decisions instead.
  foreach t in array array['salary_items', 'staff_salaries', 'salary_settings', 'salary_adjustments',
                           'salary_advances', 'salary_runs', 'salary_payments'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;
create trigger prevent_company_change before update on public.salary_items
  for each row execute function app.prevent_company_change();

grant select on public.salary_items to authenticated;
grant insert (company_id, name, kind, statutory, sort_order) on public.salary_items to authenticated;
grant update (name, sort_order, archived_at, updated_at) on public.salary_items to authenticated;
create policy salary_items_select on public.salary_items for select to authenticated
  using (app.is_member(company_id));
create policy salary_items_insert on public.salary_items for insert to authenticated
  with check (app.has_company_permission(company_id, 'salaries.manage'));
create policy salary_items_update on public.salary_items for update to authenticated
  using (app.has_company_permission(company_id, 'salaries.manage'))
  with check (app.has_company_permission(company_id, 'salaries.manage'));

grant select on public.salary_settings to authenticated;
grant insert (company_id, pay_day, require_second_approval, deduct_unpaid_leave, lateness_deduction_kobo)
  on public.salary_settings to authenticated;
grant update (pay_day, require_second_approval, deduct_unpaid_leave, lateness_deduction_kobo, updated_at)
  on public.salary_settings to authenticated;
create policy salary_settings_select on public.salary_settings for select to authenticated
  using (app.has_permission(company_id, 'salaries.view'));
create policy salary_settings_insert on public.salary_settings for insert to authenticated
  with check (app.has_company_permission(company_id, 'salaries.manage'));
create policy salary_settings_update on public.salary_settings for update to authenticated
  using (app.has_company_permission(company_id, 'salaries.manage'))
  with check (app.has_company_permission(company_id, 'salaries.manage'));

grant select on public.staff_salaries, public.staff_salary_lines, public.salary_adjustments,
  public.salary_advances to authenticated;
create policy staff_salaries_select on public.staff_salaries for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view'));
create policy staff_salary_lines_select on public.staff_salary_lines for select to authenticated
  using (exists (select 1 from public.staff_salaries s where s.id = salary_id
                 and app.has_staff_permission(s.company_id, s.employee_id, 'salaries.view')));
create policy salary_adjustments_select on public.salary_adjustments for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view'));
create policy salary_advances_select on public.salary_advances for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view')
         or app.is_own_staff_record(company_id, employee_id));

-- Runs: managers by scope; staff see the runs their own locked salary slip belongs to.
grant select on public.salary_runs, public.salary_run_staff, public.salary_run_lines,
  public.salary_payments to authenticated;
create function app.salary_run_locked(p_run uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.salary_runs where id = p_run and status = 'locked');
$$;
create function app.has_own_salary_slip(p_company uuid, p_run uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.salary_run_staff s
                 where s.run_id = p_run and app.is_own_staff_record(p_company, s.employee_id));
$$;
revoke all on function app.salary_run_locked(uuid) from public, anon;
revoke all on function app.has_own_salary_slip(uuid, uuid) from public, anon;
grant execute on function app.salary_run_locked(uuid), app.has_own_salary_slip(uuid, uuid) to authenticated;

create policy salary_runs_select on public.salary_runs for select to authenticated
  using (app.can_salary_scope(company_id, branch_id, 'salaries.view')
         or (status = 'locked' and app.has_own_salary_slip(company_id, id)));
create policy salary_run_staff_select on public.salary_run_staff for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view')
         or (app.is_own_staff_record(company_id, employee_id)
             and app.company_has_feature(company_id, 'salary_slips')
             and app.salary_run_locked(run_id)));
create policy salary_run_lines_select on public.salary_run_lines for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view')
         or (app.is_own_staff_record(company_id, employee_id)
             and app.company_has_feature(company_id, 'salary_slips')
             and app.salary_run_locked(run_id)));
create policy salary_payments_select on public.salary_payments for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'salaries.view')
         or app.is_own_staff_record(company_id, employee_id));
