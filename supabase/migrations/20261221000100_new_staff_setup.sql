-- =============================================================================
-- Phase 3: new staff setup (checklists and document requests).
--
-- * setup_templates / setup_template_items: the business's reusable checklists.
-- * staff_setups / staff_setup_items: a checklist copied for one staff member,
--   with due dates from their start date. At most one open setup per person.
-- * Item owners: the staff member or a manager. Kinds: task, document (a
--   document the staff member uploads for a manager to review), contract,
--   job_description and form (stage 2). Contract and job description items
--   complete themselves when the contract is signed or the job description
--   confirmed; a setup completes when every required item is done or skipped.
-- * Staff never change their record directly: they can only tick their own
--   tasks and upload documents they were asked for, which a manager reviews.
-- * Plan feature advanced_onboarding (Starter and above) for creating
--   templates and starting setups.
--
-- Rollback: drop the functions and triggers below, the four tables, the three
-- enums, the added employee_documents/storage policies, and restore the
-- employee_history event check from 20261115000100.
-- =============================================================================

create type public.setup_item_owner as enum ('staff', 'manager');
create type public.setup_item_kind as enum ('task', 'document', 'contract', 'job_description', 'form');
create type public.setup_item_status as enum ('pending', 'submitted', 'done', 'skipped');

-- ---------------------------------------------------------------------------
-- 1. Templates
-- ---------------------------------------------------------------------------
create table public.setup_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  starter_key text check (starter_key is null or starter_key ~ '^[a-z0-9_]{1,40}$'),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.setup_template_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  template_id uuid not null,
  position int not null default 0,
  title text not null check (char_length(trim(title)) between 1 and 150),
  details text check (details is null or char_length(details) <= 1000),
  owner public.setup_item_owner not null default 'manager',
  kind public.setup_item_kind not null default 'task',
  due_offset_days int check (due_offset_days is null or due_offset_days between -60 and 365),
  document_category text check (document_category is null or document_category in (
    'contract', 'id_document', 'certificate', 'guarantor', 'letter', 'other')),
  required boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, template_id) references public.setup_templates (company_id, id) on delete cascade,
  check (kind <> 'document' or (owner = 'staff' and document_category is not null))
);
create index setup_template_items_idx on public.setup_template_items (template_id, position);

-- ---------------------------------------------------------------------------
-- 2. A setup for one staff member
-- ---------------------------------------------------------------------------
create table public.staff_setups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  employee_id uuid not null,
  template_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 120),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'cancelled')),
  start_date date not null default current_date,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_at timestamptz,
  unique (company_id, id),
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete restrict,
  foreign key (company_id, template_id) references public.setup_templates (company_id, id) on delete set null (template_id)
);
create unique index staff_setups_one_open on public.staff_setups (employee_id) where status = 'in_progress';
create index staff_setups_company_idx on public.staff_setups (company_id, status, created_at desc);

create table public.staff_setup_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  setup_id uuid not null,
  employee_id uuid not null,
  position int not null default 0,
  title text not null check (char_length(trim(title)) between 1 and 150),
  details text check (details is null or char_length(details) <= 1000),
  owner public.setup_item_owner not null default 'manager',
  kind public.setup_item_kind not null default 'task',
  due_date date,
  required boolean not null default true,
  document_category text check (document_category is null or document_category in (
    'contract', 'id_document', 'certificate', 'guarantor', 'letter', 'other')),
  status public.setup_item_status not null default 'pending',
  document_id uuid,
  submitted_at timestamptz,
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, setup_id) references public.staff_setups (company_id, id) on delete cascade,
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete restrict,
  foreign key (company_id, document_id) references public.employee_documents (company_id, id),
  check (kind <> 'document' or (owner = 'staff' and document_category is not null))
);
create index staff_setup_items_idx on public.staff_setup_items (setup_id, position);
create index staff_setup_items_employee_idx on public.staff_setup_items (company_id, employee_id, status);

alter table public.employee_history drop constraint employee_history_event_check;
alter table public.employee_history add constraint employee_history_event_check check (event in (
  'added', 'status_changed', 'job_title_changed', 'branch_changed', 'manager_changed',
  'employment_type_changed', 'details_updated', 'private_details_updated',
  'document_added', 'document_archived', 'portal_linked',
  'job_description_changed', 'job_description_acknowledged', 'contract_signed',
  'setup_started', 'setup_completed', 'setup_cancelled'));

-- ---------------------------------------------------------------------------
-- 3. Rules
-- ---------------------------------------------------------------------------

-- Items can be changed by clients only through the functions below, except a
-- manager editing an item's wording, due date or note.
create function app.staff_setup_items_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if app.is_client_context() and (
    (new.status, new.document_id, new.done_at, new.done_by, new.submitted_at, new.kind, new.owner,
     new.setup_id, new.employee_id, new.document_category)
    is distinct from
    (old.status, old.document_id, old.done_at, old.done_by, old.submitted_at, old.kind, old.owner,
     old.setup_id, old.employee_id, old.document_category)
  ) then
    raise exception 'setup_item_locked' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger staff_setup_items_guard before update on public.staff_setup_items
  for each row execute function app.staff_setup_items_guard();

-- Items added by hand go to the setup's staff member; setups must be open.
create function app.staff_setup_items_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setups;
begin
  select * into v from public.staff_setups where company_id = new.company_id and id = new.setup_id;
  if v.status <> 'in_progress' then
    raise exception 'setup_closed' using errcode = '22023';
  end if;
  new.employee_id := v.employee_id;
  if app.is_client_context() then
    new.status := 'pending';
    new.document_id := null;
    new.done_at := null;
    new.done_by := null;
    new.submitted_at := null;
  end if;
  return new;
end;
$$;
create trigger staff_setup_items_insert before insert on public.staff_setup_items
  for each row execute function app.staff_setup_items_insert();

-- A setup is complete when every required item is done or skipped.
create function app.refresh_setup_status(p_setup uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setups;
begin
  select * into v from public.staff_setups where id = p_setup for update;
  if v.id is null or v.status <> 'in_progress' then
    return;
  end if;
  if not exists (
    select 1 from public.staff_setup_items i
    where i.setup_id = v.id and i.required and i.status not in ('done', 'skipped')
  ) and exists (select 1 from public.staff_setup_items i where i.setup_id = v.id) then
    update public.staff_setups set status = 'completed', completed_at = now() where id = v.id;
    insert into public.employee_history (company_id, employee_id, event, details)
    values (v.company_id, v.employee_id, 'setup_completed', jsonb_build_object('name', v.title));
  end if;
end;
$$;

create function app.staff_setup_items_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.refresh_setup_status(new.setup_id);
  return null;
end;
$$;
create trigger staff_setup_items_after after update of status on public.staff_setup_items
  for each row when (new.status is distinct from old.status)
  execute function app.staff_setup_items_after();

-- Contract and job description items complete themselves.
create function app.complete_setup_items_for(p_company uuid, p_employee uuid, p_kind public.setup_item_kind)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.staff_setup_items i
  set status = 'done', done_at = now()
  from public.staff_setups s
  where s.id = i.setup_id and s.status = 'in_progress'
    and i.company_id = p_company and i.employee_id = p_employee
    and i.kind = p_kind and i.status in ('pending', 'submitted');
end;
$$;

create function app.setup_on_contract_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and new.kind = 'contract' then
    perform app.complete_setup_items_for(new.company_id, new.employee_id, 'contract');
  end if;
  return null;
end;
$$;
create trigger setup_on_contract_completed after update of status on public.contracts
  for each row execute function app.setup_on_contract_completed();

create function app.setup_on_job_description_acknowledged()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.complete_setup_items_for(new.company_id, new.employee_id, 'job_description');
  return null;
end;
$$;
create trigger setup_on_job_description_acknowledged after insert on public.job_description_acknowledgements
  for each row execute function app.setup_on_job_description_acknowledged();

-- ---------------------------------------------------------------------------
-- 4. Actions (RPC)
-- ---------------------------------------------------------------------------

-- Start a setup for a staff member from a template (or empty), dating items from the start date.
create function public.start_staff_setup(p_employee uuid, p_template uuid, p_start_date date, p_title text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp public.employees;
  v_tpl public.setup_templates;
  v_id uuid;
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
  insert into public.staff_setups (company_id, employee_id, template_id, title, start_date)
  values (v_emp.company_id, v_emp.id, v_tpl.id,
          coalesce(nullif(trim(p_title), ''), v_tpl.name, 'New staff setup'),
          coalesce(p_start_date, v_emp.start_date, current_date))
  returning id into v_id;
  if v_tpl.id is not null then
    insert into public.staff_setup_items (company_id, setup_id, employee_id, position, title, details,
                                          owner, kind, due_date, required, document_category)
    select v_emp.company_id, v_id, v_emp.id, t.position, t.title, t.details, t.owner, t.kind,
           case when t.due_offset_days is null then null
                else coalesce(p_start_date, v_emp.start_date, current_date) + t.due_offset_days end,
           t.required, t.document_category
    from public.setup_template_items t
    where t.template_id = v_tpl.id
    order by t.position;
  end if;
  insert into public.employee_history (company_id, employee_id, event, details)
  values (v_emp.company_id, v_emp.id, 'setup_started',
          jsonb_build_object('name', coalesce(nullif(trim(p_title), ''), v_tpl.name, 'New staff setup')));
  -- Items already satisfied (contract signed, job description confirmed) tick at once.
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

-- A manager marks an item done, skipped, or back to pending (for example a document to redo).
create function public.set_setup_item_status(p_item uuid, p_status public.setup_item_status, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setup_items;
  v_setup public.staff_setups;
begin
  select * into v from public.staff_setup_items where id = p_item for update;
  if v.id is null or not app.has_staff_permission(v.company_id, v.employee_id, 'staff.manage') then
    raise exception 'You don''t have access to this staff record' using errcode = '42501';
  end if;
  select * into v_setup from public.staff_setups where id = v.setup_id;
  if v_setup.status <> 'in_progress' then
    raise exception 'setup_closed' using errcode = '22023';
  end if;
  if p_status = 'submitted' then
    raise exception 'Only the staff member can submit an item' using errcode = '22023';
  end if;
  update public.staff_setup_items
  set status = p_status,
      done_at = case when p_status in ('done', 'skipped') then now() else null end,
      done_by = case when p_status in ('done', 'skipped') then auth.uid() else null end,
      document_id = case when p_status = 'pending' then null else document_id end,
      submitted_at = case when p_status = 'pending' then null else submitted_at end,
      note = coalesce(nullif(left(trim(coalesce(p_note, '')), 500), ''), note)
  where id = v.id;
end;
$$;

-- A staff member ticks one of their own tasks.
create function public.complete_my_setup_item(p_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setup_items;
begin
  select * into v from public.staff_setup_items where id = p_item for update;
  if v.id is null or not app.is_own_staff_record(v.company_id, v.employee_id) then
    raise exception 'You don''t have access to this item' using errcode = '42501';
  end if;
  if v.owner <> 'staff' or v.kind <> 'task' then
    raise exception 'This item is completed another way' using errcode = '22023';
  end if;
  if not exists (select 1 from public.staff_setups s where s.id = v.setup_id and s.status = 'in_progress') then
    raise exception 'setup_closed' using errcode = '22023';
  end if;
  update public.staff_setup_items
  set status = 'done', done_at = now(), done_by = auth.uid()
  where id = v.id and status = 'pending';
end;
$$;

-- A staff member hands in a document they were asked for. A manager then reviews it.
create function public.submit_setup_document(p_item uuid, p_document uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setup_items;
begin
  select * into v from public.staff_setup_items where id = p_item for update;
  if v.id is null or not app.is_own_staff_record(v.company_id, v.employee_id) then
    raise exception 'You don''t have access to this item' using errcode = '42501';
  end if;
  if v.kind <> 'document' or v.status not in ('pending') then
    raise exception 'This item isn''t waiting for a document' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.employee_documents d
    where d.company_id = v.company_id and d.id = p_document and d.employee_id = v.employee_id
      and d.uploaded_by = auth.uid() and d.archived_at is null
  ) then
    raise exception 'document_not_found' using errcode = '22023';
  end if;
  update public.staff_setup_items
  set status = 'submitted', document_id = p_document, submitted_at = now()
  where id = v.id;
end;
$$;

create function public.cancel_staff_setup(p_setup uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.staff_setups;
begin
  select * into v from public.staff_setups where id = p_setup for update;
  if v.id is null or not app.has_staff_permission(v.company_id, v.employee_id, 'staff.manage') then
    raise exception 'You don''t have access to this staff record' using errcode = '42501';
  end if;
  if v.status <> 'in_progress' then
    raise exception 'setup_closed' using errcode = '22023';
  end if;
  update public.staff_setups set status = 'cancelled', cancelled_at = now() where id = v.id;
  insert into public.employee_history (company_id, employee_id, event, details)
  values (v.company_id, v.employee_id, 'setup_cancelled', jsonb_build_object('name', v.title));
end;
$$;

revoke all on function public.start_staff_setup(uuid, uuid, date, text) from public, anon;
revoke all on function public.set_setup_item_status(uuid, public.setup_item_status, text) from public, anon;
revoke all on function public.complete_my_setup_item(uuid) from public, anon;
revoke all on function public.submit_setup_document(uuid, uuid) from public, anon;
revoke all on function public.cancel_staff_setup(uuid) from public, anon;
grant execute on function public.start_staff_setup(uuid, uuid, date, text) to authenticated;
grant execute on function public.set_setup_item_status(uuid, public.setup_item_status, text) to authenticated;
grant execute on function public.complete_my_setup_item(uuid) to authenticated;
grant execute on function public.submit_setup_document(uuid, uuid) to authenticated;
grant execute on function public.cancel_staff_setup(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Staff upload the documents they were asked for
-- ---------------------------------------------------------------------------
create function app.has_open_document_request(p_company uuid, p_employee uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_own_staff_record(p_company, p_employee) and exists (
    select 1 from public.staff_setup_items i
    join public.staff_setups s on s.id = i.setup_id and s.status = 'in_progress'
    where i.company_id = p_company and i.employee_id = p_employee
      and i.kind = 'document' and i.status = 'pending'
  );
$$;
revoke all on function app.has_open_document_request(uuid, uuid) from public, anon;
grant execute on function app.has_open_document_request(uuid, uuid) to authenticated, service_role;

create policy employee_documents_insert_requested on public.employee_documents for insert to authenticated
  with check (app.has_open_document_request(company_id, employee_id));

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $p$
      create policy staff_documents_insert_requested on storage.objects for insert to authenticated
      with check (
        bucket_id = 'staff-documents'
        and app.has_open_document_request(((storage.foldername(name))[1])::uuid,
                                          ((storage.foldername(name))[2])::uuid)
      )
    $p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Row security and privileges
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.setup_templates
  for each row execute function app.set_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array['setup_templates', 'setup_template_items', 'staff_setups', 'staff_setup_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('create trigger prevent_company_change before update on public.%I
                    for each row execute function app.prevent_company_change()', t);
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t);
  end loop;
end;
$$;

-- Templates: readable by people who manage staff anywhere; written by company-wide managers.
grant select on public.setup_templates to authenticated;
grant insert (company_id, name, description, starter_key) on public.setup_templates to authenticated;
grant update (name, description, archived_at) on public.setup_templates to authenticated;
create policy setup_templates_select on public.setup_templates for select to authenticated
  using (app.has_permission_anywhere(company_id, 'staff.manage'));
create policy setup_templates_insert on public.setup_templates for insert to authenticated
  with check (app.has_company_permission(company_id, 'staff.manage')
              and app.company_has_feature(company_id, 'advanced_onboarding'));
create policy setup_templates_update on public.setup_templates for update to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'))
  with check (app.has_company_permission(company_id, 'staff.manage'));

grant select, delete on public.setup_template_items to authenticated;
grant insert (company_id, template_id, position, title, details, owner, kind, due_offset_days,
              document_category, required) on public.setup_template_items to authenticated;
grant update (position, title, details, owner, kind, due_offset_days, document_category, required)
  on public.setup_template_items to authenticated;
create policy setup_template_items_select on public.setup_template_items for select to authenticated
  using (app.has_permission_anywhere(company_id, 'staff.manage'));
create policy setup_template_items_write on public.setup_template_items for insert to authenticated
  with check (app.has_company_permission(company_id, 'staff.manage'));
create policy setup_template_items_update on public.setup_template_items for update to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'))
  with check (app.has_company_permission(company_id, 'staff.manage'));
create policy setup_template_items_delete on public.setup_template_items for delete to authenticated
  using (app.has_company_permission(company_id, 'staff.manage'));

-- Setups: started through start_staff_setup(); seen by staff viewers for that branch and by the staff member.
grant select on public.staff_setups to authenticated;
grant update (title) on public.staff_setups to authenticated;
create policy staff_setups_select on public.staff_setups for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'staff.view')
         or app.is_own_staff_record(company_id, employee_id));
create policy staff_setups_update on public.staff_setups for update to authenticated
  using (status = 'in_progress' and app.has_staff_permission(company_id, employee_id, 'staff.manage'))
  with check (app.has_staff_permission(company_id, employee_id, 'staff.manage'));

grant select on public.staff_setup_items to authenticated;
grant insert (company_id, setup_id, position, title, details, owner, kind, due_date, required, document_category)
  on public.staff_setup_items to authenticated;
grant update (position, title, details, due_date, required, note) on public.staff_setup_items to authenticated;
create policy staff_setup_items_select on public.staff_setup_items for select to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'staff.view')
         or app.is_own_staff_record(company_id, employee_id));
create policy staff_setup_items_insert on public.staff_setup_items for insert to authenticated
  with check (exists (
    select 1 from public.staff_setups s
    where s.company_id = staff_setup_items.company_id and s.id = staff_setup_items.setup_id
      and app.has_staff_permission(s.company_id, s.employee_id, 'staff.manage')
  ));
create policy staff_setup_items_update on public.staff_setup_items for update to authenticated
  using (app.has_staff_permission(company_id, employee_id, 'staff.manage'))
  with check (app.has_staff_permission(company_id, employee_id, 'staff.manage'));
