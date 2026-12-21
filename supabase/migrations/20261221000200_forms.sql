-- =============================================================================
-- Phase 3: forms built by the business, filled in by staff, approved by a manager.
--
-- A form is a list of fields (text, number, date, choices, yes/no, phone,
-- email). Sending a form to a staff member creates an assignment holding a
-- snapshot of the fields, so later edits to the form never change what a
-- person was asked. Answers live in form_responses, readable by the staff
-- member and, for private forms, only by people with staff.sensitive.
--
-- Fields can be linked to the staff record ("maps_to"). When a manager
-- approves the answers, linked values are copied into the record in the same
-- transaction. Copying into private details needs staff.sensitive. Staff never
-- change their record directly.
--
-- Forms can be a step in a new staff setup (setup item kind 'form').
-- Plan feature: advanced_onboarding (Starter and above), like new staff setup.
-- =============================================================================

create type public.form_field_type as enum (
  'short_text', 'long_text', 'number', 'date', 'single_choice', 'multi_choice', 'yes_no', 'phone', 'email'
);
create type public.form_assignment_status as enum ('pending', 'submitted', 'approved', 'returned', 'cancelled');

-- Staff record fields a form field may fill in on approval.
create function app.form_map_targets()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'phone',
    'date_of_birth', 'gender', 'address_line1', 'address_line2', 'city', 'state',
    'emergency_name', 'emergency_phone', 'emergency_relationship',
    'kin_name', 'kin_phone', 'kin_relationship',
    'bank_name', 'bank_account_number', 'bank_account_name',
    'tin', 'pension_pin', 'pfa_name'
  ]::text[];
$$;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table public.forms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  starter_key text check (starter_key is null or starter_key ~ '^[a-z0-9_]{1,40}$'),
  -- Answers only visible to people who can see private staff details (and the staff member).
  is_private boolean not null default true,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.form_fields (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  form_id uuid not null,
  position int not null default 0,
  label text not null check (char_length(trim(label)) between 1 and 200),
  help text check (help is null or char_length(help) <= 500),
  type public.form_field_type not null,
  required boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  maps_to text,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, form_id) references public.forms (company_id, id) on delete cascade,
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 30),
  check (type not in ('single_choice', 'multi_choice') or jsonb_array_length(options) between 2 and 30),
  check (maps_to is null or maps_to = any (app.form_map_targets())),
  check (maps_to <> 'date_of_birth' or type = 'date'),
  check (maps_to <> 'gender' or type = 'single_choice'),
  check (maps_to not in ('phone', 'emergency_phone', 'kin_phone') or type = 'phone')
);
create index form_fields_idx on public.form_fields (form_id, position);
create unique index form_fields_one_target on public.form_fields (form_id, maps_to) where maps_to is not null;

create table public.form_assignments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  form_id uuid,
  employee_id uuid not null,
  form_name text not null,
  is_private boolean not null,
  -- The fields as they were when the form was sent: [{id,label,help,type,required,options,maps_to}]
  fields jsonb not null,
  status public.form_assignment_status not null default 'pending',
  due_date date,
  note text check (note is null or char_length(note) <= 500),
  setup_item_id uuid,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  unique (company_id, id),
  foreign key (company_id, form_id) references public.forms (company_id, id) on delete set null (form_id),
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete cascade,
  check (jsonb_typeof(fields) = 'array')
);
create index form_assignments_employee_idx on public.form_assignments (company_id, employee_id, status);
create index form_assignments_company_idx on public.form_assignments (company_id, status, created_at desc);

create table public.form_responses (
  assignment_id uuid primary key,
  company_id uuid not null,
  employee_id uuid not null,
  answers jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  foreign key (company_id, assignment_id) references public.form_assignments (company_id, id) on delete cascade,
  check (jsonb_typeof(answers) = 'object')
);

-- Setup checklists can include a form.
alter table public.setup_template_items add column form_id uuid;
alter table public.setup_template_items
  add constraint setup_template_items_form_fk foreign key (company_id, form_id)
  references public.forms (company_id, id) on delete restrict;
alter table public.setup_template_items
  add constraint setup_template_items_form_check check (kind <> 'form' or form_id is not null);
grant insert (form_id), update (form_id) on public.setup_template_items to authenticated;

alter table public.staff_setup_items add column form_assignment_id uuid;
alter table public.staff_setup_items
  add constraint staff_setup_items_form_fk foreign key (company_id, form_assignment_id)
  references public.form_assignments (company_id, id) on delete set null (form_assignment_id);
alter table public.form_assignments
  add constraint form_assignments_setup_item_fk foreign key (company_id, setup_item_id)
  references public.staff_setup_items (company_id, id) on delete set null (setup_item_id);

-- Form items are created by start_staff_setup() only: a form item must point at its
-- form assignment, and clients have no privilege on that column.
alter table public.staff_setup_items
  add constraint staff_setup_items_form_check check (kind <> 'form' or form_assignment_id is not null);

-- ---------------------------------------------------------------------------
-- 2. Internal helpers
-- ---------------------------------------------------------------------------
create function app.create_form_assignment(
  p_company uuid, p_employee uuid, p_form uuid, p_due date, p_setup_item uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_form public.forms;
  v_fields jsonb;
  v_id uuid;
begin
  select * into v_form from public.forms where company_id = p_company and id = p_form;
  if v_form.id is null then
    raise exception 'form_not_found' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', f.id, 'label', f.label, 'help', f.help, 'type', f.type, 'required', f.required,
           'options', f.options, 'maps_to', f.maps_to) order by f.position, f.created_at), '[]'::jsonb)
  into v_fields
  from public.form_fields f where f.form_id = v_form.id;
  if jsonb_array_length(v_fields) = 0 then
    raise exception 'form_empty' using errcode = '22023';
  end if;
  insert into public.form_assignments (company_id, form_id, employee_id, form_name, is_private, fields,
                                       due_date, setup_item_id)
  values (p_company, v_form.id, p_employee, v_form.name,
          v_form.is_private or exists (select 1 from jsonb_array_elements(v_fields) e
                                       where e->>'maps_to' is not null and e->>'maps_to' <> 'phone'),
          v_fields, p_due, p_setup_item)
  returning id into v_id;
  insert into public.form_responses (assignment_id, company_id, employee_id)
  values (v_id, p_company, p_employee);
  return v_id;
end;
$$;
revoke all on function app.create_form_assignment(uuid, uuid, uuid, date, uuid) from public, anon, authenticated;

-- Can this person see (and review) the answers of this assignment?
create function app.can_review_form(p_company uuid, p_employee uuid, p_private boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.has_staff_permission(p_company, p_employee, 'staff.sensitive')
      or (not p_private and app.has_staff_permission(p_company, p_employee, 'staff.manage'));
$$;
revoke all on function app.can_review_form(uuid, uuid, boolean) from public, anon;
grant execute on function app.can_review_form(uuid, uuid, boolean) to authenticated, service_role;

-- Keep a linked setup item in step with its form.
create function app.sync_setup_item_from_form(p_assignment public.form_assignments)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_assignment.setup_item_id is null then
    return;
  end if;
  update public.staff_setup_items i
  set status = case p_assignment.status
                 when 'submitted' then 'submitted'::public.setup_item_status
                 when 'approved' then 'done'::public.setup_item_status
                 when 'cancelled' then 'skipped'::public.setup_item_status
                 else 'pending'::public.setup_item_status end,
      submitted_at = case when p_assignment.status = 'submitted' then now() else i.submitted_at end,
      done_at = case when p_assignment.status in ('approved', 'cancelled') then now() else null end,
      done_by = case when p_assignment.status in ('approved', 'cancelled') then auth.uid() else null end,
      note = case when p_assignment.status = 'returned' then p_assignment.note else i.note end
  from public.staff_setups s
  where i.id = p_assignment.setup_item_id and s.id = i.setup_id and s.status = 'in_progress';
end;
$$;
revoke all on function app.sync_setup_item_from_form(public.form_assignments) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Setups create form assignments for their form items
-- ---------------------------------------------------------------------------
create or replace function public.start_staff_setup(p_employee uuid, p_template uuid, p_start_date date, p_title text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_tpl public.setup_templates;
  v_id uuid;
  v_start date;
  r record;
  v_assignment uuid;
  v_item uuid;
begin
  select * into v_emp from public.employees where id = p_employee;
  if v_emp.id is null or not app.has_staff_permission(v_emp.company_id, v_emp.id, 'staff.manage') then
    raise exception 'You don''t have access to this staff record' using errcode = '42501';
  end if;
  if not app.company_has_feature(v_emp.company_id, 'advanced_onboarding') then
    raise exception 'feature_not_in_plan:advanced_onboarding' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.staff_setups where employee_id = v_emp.id and status = 'in_progress') then
    raise exception 'setup_already_open' using errcode = '22023';
  end if;
  if p_template is not null then
    select * into v_tpl from public.setup_templates
    where company_id = v_emp.company_id and id = p_template and archived_at is null;
    if v_tpl.id is null then
      raise exception 'template_not_found' using errcode = '22023';
    end if;
  end if;
  v_start := coalesce(p_start_date, v_emp.start_date, current_date);
  insert into public.staff_setups (company_id, employee_id, template_id, title, start_date)
  values (v_emp.company_id, v_emp.id, v_tpl.id,
          coalesce(nullif(trim(p_title), ''), v_tpl.name, 'New staff setup'), v_start)
  returning id into v_id;
  if v_tpl.id is not null then
    for r in
      select t.* from public.setup_template_items t
      where t.template_id = v_tpl.id
      order by t.position, t.created_at
    loop
      if r.kind = 'form' then
        -- Skip forms that were archived or emptied since the checklist was saved.
        continue when not exists (
          select 1 from public.forms f
          where f.id = r.form_id and f.archived_at is null
            and exists (select 1 from public.form_fields ff where ff.form_id = f.id)
        );
      end if;
      v_assignment := null;
      if r.kind = 'form' then
        v_assignment := app.create_form_assignment(
          v_emp.company_id, v_emp.id, r.form_id,
          case when r.due_offset_days is null then null else v_start + r.due_offset_days end, null);
      end if;
      insert into public.staff_setup_items (company_id, setup_id, employee_id, position, title, details,
                                            owner, kind, due_date, required, document_category,
                                            form_assignment_id)
      values (v_emp.company_id, v_id, v_emp.id, r.position, r.title, r.details, r.owner, r.kind,
              case when r.due_offset_days is null then null else v_start + r.due_offset_days end,
              r.required, r.document_category, v_assignment)
      returning id into v_item;
      if v_assignment is not null then
        update public.form_assignments set setup_item_id = v_item where id = v_assignment;
      end if;
    end loop;
  end if;
  insert into public.employee_history (company_id, employee_id, event, details)
  values (v_emp.company_id, v_emp.id, 'setup_started',
          jsonb_build_object('name', coalesce(nullif(trim(p_title), ''), v_tpl.name, 'New staff setup')));
  if exists (select 1 from public.contracts c where c.employee_id = v_emp.id and c.kind = 'contract' and c.status = 'completed') then
    perform app.complete_setup_items_for(v_emp.company_id, v_emp.id, 'contract');
  end if;
  if exists (
    select 1 from public.job_description_acknowledgements a
    join public.job_description_versions jv on jv.id = a.version_id
    where a.employee_id = v_emp.id and jv.job_description_id = v_emp.job_description_id
  ) then
    perform app.complete_setup_items_for(v_emp.company_id, v_emp.id, 'job_description');
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Actions (RPC)
-- ---------------------------------------------------------------------------

-- Send a form to one or more staff members. Returns how many were sent.
create function public.assign_form(p_form uuid, p_employees uuid[], p_due date default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_form public.forms;
  v_emp uuid;
  v_count int := 0;
begin
  select * into v_form from public.forms where id = p_form;
  if v_form.id is null or not app.has_permission_anywhere(v_form.company_id, 'staff.manage') then
    raise exception 'form_not_found' using errcode = '22023';
  end if;
  if not app.company_has_feature(v_form.company_id, 'advanced_onboarding') then
    raise exception 'feature_not_in_plan:advanced_onboarding' using errcode = 'P0001';
  end if;
  if v_form.archived_at is not null then
    raise exception 'form_not_found' using errcode = '22023';
  end if;
  if coalesce(array_length(p_employees, 1), 0) = 0 or array_length(p_employees, 1) > 200 then
    raise exception 'Choose between 1 and 200 staff' using errcode = '22023';
  end if;
  foreach v_emp in array (select array_agg(distinct e) from unnest(p_employees) e) loop
    if not exists (select 1 from public.employees where id = v_emp and company_id = v_form.company_id)
       or not app.has_staff_permission(v_form.company_id, v_emp, 'staff.manage') then
      raise exception 'You don''t have access to this staff record' using errcode = '42501';
    end if;
    perform app.create_form_assignment(v_form.company_id, v_emp, v_form.id, p_due, null);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- The staff member sends their answers. Answers are checked against the fields they were sent.
create function public.submit_form_response(p_assignment uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.form_assignments;
  f jsonb;
  v_val jsonb;
  v_text text;
  v_clean jsonb := '{}'::jsonb;
  v_label text;
  v_type text;
begin
  select * into v from public.form_assignments where id = p_assignment for update;
  if v.id is null or not app.is_own_staff_record(v.company_id, v.employee_id) then
    raise exception 'You don''t have access to this form' using errcode = '42501';
  end if;
  if v.status not in ('pending', 'returned') then
    raise exception 'form_not_open' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'form_answers_invalid' using errcode = '22023';
  end if;
  for f in select * from jsonb_array_elements(v.fields) loop
    v_val := p_answers -> (f->>'id');
    v_label := f->>'label';
    if v_val is null or v_val = 'null'::jsonb or v_val = '""'::jsonb or v_val = '[]'::jsonb then
      if (f->>'required')::boolean then
        raise exception 'form_answer_required:%', left(v_label, 80) using errcode = '22023';
      end if;
      continue;
    end if;
    v_type := f->>'type';
    if v_type = 'multi_choice' then
      if jsonb_typeof(v_val) <> 'array' or exists (
        select 1 from jsonb_array_elements(v_val) x where not (f->'options' @> jsonb_build_array(x))
      ) then
        raise exception 'form_answer_invalid:%', left(v_label, 80) using errcode = '22023';
      end if;
    elsif v_type = 'yes_no' then
      if jsonb_typeof(v_val) <> 'boolean' then
        raise exception 'form_answer_invalid:%', left(v_label, 80) using errcode = '22023';
      end if;
    else
      if jsonb_typeof(v_val) <> 'string' then
        raise exception 'form_answer_invalid:%', left(v_label, 80) using errcode = '22023';
      end if;
      v_text := trim(v_val #>> '{}');
      if char_length(v_text) > (case when v_type = 'long_text' then 4000 else 300 end)
         or (v_type = 'single_choice' and not (f->'options' @> jsonb_build_array(v_text)))
         or (v_type = 'number' and v_text !~ '^-?[0-9]{1,12}(\.[0-9]{1,4})?$')
         or (v_type = 'date' and v_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
         or (v_type = 'phone' and v_text !~ '^[+0-9 ()-]{7,32}$')
         or (v_type = 'email' and v_text !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
        raise exception 'form_answer_invalid:%', left(v_label, 80) using errcode = '22023';
      end if;
      if v_type = 'date' then
        begin
          perform v_text::date;
        exception when others then
          raise exception 'form_answer_invalid:%', left(v_label, 80) using errcode = '22023';
        end;
      end if;
      v_val := to_jsonb(v_text);
    end if;
    v_clean := v_clean || jsonb_build_object(f->>'id', v_val);
  end loop;

  update public.form_responses set answers = v_clean, updated_at = now() where assignment_id = v.id;
  update public.form_assignments set status = 'submitted', submitted_at = now()
  where id = v.id returning * into v;
  perform app.sync_setup_item_from_form(v);
end;
$$;

-- A manager approves the answers (copying linked ones into the staff record) or sends them back.
create function public.review_form_response(p_assignment uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.form_assignments;
  v_answers jsonb;
  f jsonb;
  v_target text;
  v_text text;
  v_private jsonb := '{}'::jsonb;
  v_address jsonb := '{}'::jsonb;
  v_phone text;
begin
  select * into v from public.form_assignments where id = p_assignment for update;
  if v.id is null or not app.can_review_form(v.company_id, v.employee_id, v.is_private) then
    raise exception 'You don''t have access to this form' using errcode = '42501';
  end if;
  if v.status <> 'submitted' then
    raise exception 'form_not_submitted' using errcode = '22023';
  end if;

  if not p_approve then
    update public.form_assignments
    set status = 'returned', note = nullif(left(trim(coalesce(p_note, '')), 500), ''),
        reviewed_at = now(), reviewed_by = auth.uid()
    where id = v.id returning * into v;
    perform app.sync_setup_item_from_form(v);
    return;
  end if;

  select answers into v_answers from public.form_responses where assignment_id = v.id;
  for f in select * from jsonb_array_elements(v.fields) where value->>'maps_to' is not null loop
    v_target := f->>'maps_to';
    v_text := nullif(trim(coalesce(v_answers ->> (f->>'id'), '')), '');
    continue when v_text is null;
    if v_target = 'phone' then
      v_phone := v_text;
    elsif v_target in ('address_line1', 'address_line2', 'city', 'state') then
      v_address := v_address || jsonb_build_object(
        case v_target when 'address_line1' then 'line1' when 'address_line2' then 'line2' else v_target end,
        v_text);
    elsif v_target = 'gender' then
      v_private := v_private || jsonb_build_object('gender', lower(replace(v_text, ' ', '_')));
    elsif v_target = 'bank_account_number' then
      v_private := v_private || jsonb_build_object(v_target, regexp_replace(v_text, '\s', '', 'g'));
    else
      v_private := v_private || jsonb_build_object(v_target, v_text);
    end if;
  end loop;

  if (v_private <> '{}'::jsonb or v_address <> '{}'::jsonb)
     and not app.has_staff_permission(v.company_id, v.employee_id, 'staff.sensitive') then
    raise exception 'form_needs_private_access' using errcode = '42501';
  end if;
  if v_private <> '{}'::jsonb or v_address <> '{}'::jsonb then
    insert into public.employee_private (employee_id, company_id)
    values (v.employee_id, v.company_id)
    on conflict (employee_id) do nothing;
    update public.employee_private p
    set date_of_birth = coalesce((v_private->>'date_of_birth')::date, p.date_of_birth),
        gender = coalesce(v_private->>'gender', p.gender),
        home_address = p.home_address || v_address,
        emergency_name = coalesce(v_private->>'emergency_name', p.emergency_name),
        emergency_phone = coalesce(v_private->>'emergency_phone', p.emergency_phone),
        emergency_relationship = coalesce(v_private->>'emergency_relationship', p.emergency_relationship),
        kin_name = coalesce(v_private->>'kin_name', p.kin_name),
        kin_phone = coalesce(v_private->>'kin_phone', p.kin_phone),
        kin_relationship = coalesce(v_private->>'kin_relationship', p.kin_relationship),
        bank_name = coalesce(v_private->>'bank_name', p.bank_name),
        bank_account_number = coalesce(v_private->>'bank_account_number', p.bank_account_number),
        bank_account_name = coalesce(v_private->>'bank_account_name', p.bank_account_name),
        tin = coalesce(v_private->>'tin', p.tin),
        pension_pin = coalesce(v_private->>'pension_pin', p.pension_pin),
        pfa_name = coalesce(v_private->>'pfa_name', p.pfa_name),
        updated_by = auth.uid()
    where p.employee_id = v.employee_id;
  end if;
  if v_phone is not null then
    update public.employees set phone = v_phone where id = v.employee_id;
  end if;

  update public.form_assignments
  set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(), note = null
  where id = v.id returning * into v;
  perform app.sync_setup_item_from_form(v);
end;
$$;

-- A manager withdraws a form that hasn't been approved.
create function public.cancel_form_assignment(p_assignment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.form_assignments;
begin
  select * into v from public.form_assignments where id = p_assignment for update;
  if v.id is null or not app.has_staff_permission(v.company_id, v.employee_id, 'staff.manage') then
    raise exception 'You don''t have access to this staff record' using errcode = '42501';
  end if;
  if v.status in ('approved', 'cancelled') then
    raise exception 'form_not_open' using errcode = '22023';
  end if;
  update public.form_assignments set status = 'cancelled', reviewed_at = now(), reviewed_by = auth.uid()
  where id = v.id returning * into v;
  perform app.sync_setup_item_from_form(v);
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.assign_form(uuid, uuid[], date)',
    'public.submit_form_response(uuid, jsonb)',
    'public.review_form_response(uuid, boolean, text)',
    'public.cancel_form_assignment(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Row security and privileges
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.forms
  for each row execute function app.set_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array['forms', 'form_fields', 'form_assignments', 'form_responses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('create trigger prevent_company_change before update on public.%I
                    for each row execute function app.prevent_company_change()', t);
  end loop;
  -- Answers can hold bank details: audit the change, not the content.
  foreach t in array array['forms', 'form_fields', 'form_assignments'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;

-- Forms: built by company-wide staff managers; readable by anyone who manages staff.
grant select on public.forms to authenticated;
grant insert (company_id, name, description, starter_key, is_private) on public.forms to authenticated;
grant update (name, description, is_private, archived_at) on public.forms to authenticated;
create policy forms_select on public.forms for select to authenticated
  using (app.has_permission_anywhere(company_id, 'staff.manage'));
create policy forms_insert on public.forms for insert to authenticated
  with check (app.has_company_permission(company_id, 'staff.manage')
              and app.company_has_feature(company_id, 'advanced_onboarding'));
create policy forms_update on public.forms for update to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'))
  with check (app.has_company_permission(company_id, 'staff.manage'));

grant select, delete on public.form_fields to authenticated;
grant insert (company_id, form_id, position, label, help, type, required, options, maps_to)
  on public.form_fields to authenticated;
grant update (position, label, help, type, required, options, maps_to) on public.form_fields to authenticated;
create policy form_fields_select on public.form_fields for select to authenticated
  using (app.has_permission_anywhere(company_id, 'staff.manage'));
create policy form_fields_insert on public.form_fields for insert to authenticated
  with check (app.has_company_permission(company_id, 'staff.manage'));
create policy form_fields_update on public.form_fields for update to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'))
  with check (app.has_company_permission(company_id, 'staff.manage'));
create policy form_fields_delete on public.form_fields for delete to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'));

-- Assignments (who was sent what, and where it stands): staff viewers for that branch, and the staff member.
grant select on public.form_assignments to authenticated;
create policy form_assignments_select on public.form_assignments for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'staff.view')
         or app.is_own_staff_record(company_id, employee_id));

-- Answers: the staff member, and reviewers (staff.sensitive, or staff.manage for forms that aren't private).
grant select on public.form_responses to authenticated;
create policy form_responses_select on public.form_responses for select to authenticated
  using (
    app.is_own_staff_record(company_id, employee_id)
    or exists (
      select 1 from public.form_assignments a
      where a.company_id = form_responses.company_id and a.id = form_responses.assignment_id
        and app.can_review_form(a.company_id, a.employee_id, a.is_private)
    )
  );

comment on table public.form_responses is
  'Answers to a form. Written only by submit_form_response(); may hold private details, so not audited row by row.';
