"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { getTenant } from "@/lib/tenancy";
import { assertFeature } from "@/lib/entitlements";
import { userMessageFor } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/forms";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { ALLOWED_FILE_TYPES, MAX_FILE_BYTES } from "@/lib/files";
import {
  idSchema,
  itemStatusSchema,
  setupItemSchema,
  setupTemplateSchema,
  startSetupSchema,
  submitDocumentSchema,
} from "../schemas";

const BUCKET = "staff-documents";
const slugOf = (formData: FormData) => encodeURIComponent(String(formData.get("slug") ?? ""));

// ---------------------------------------------------------------------------
// Checklists (templates)
// ---------------------------------------------------------------------------
type ItemRow = z.output<typeof setupTemplateSchema>["items"][number];

async function replaceTemplateItems(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  templateId: string,
  items: ItemRow[],
) {
  const { error: delError } = await supabase
    .from("setup_template_items")
    .delete()
    .eq("company_id", companyId)
    .eq("template_id", templateId);
  check(delError, "clear checklist items");
  const { error } = await supabase.from("setup_template_items").insert(
    items.map((i, position) => ({
      company_id: companyId,
      template_id: templateId,
      position,
      title: i.title,
      details: i.details,
      owner: i.owner,
      kind: i.kind,
      due_offset_days: i.dueOffsetDays,
      document_category: i.documentCategory,
      form_id: i.formId,
      required: i.required,
    })),
  );
  check(error, "save checklist items");
}

export async function saveSetupTemplate(_prev: FormState, formData: FormData) {
  let id: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "staff.manage",
    schema: setupTemplateSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "advanced_onboarding");
      if (data.id) {
        const { data: row, error } = await supabase
          .from("setup_templates")
          .update({ name: data.name, description: data.description })
          .eq("company_id", ctx.company.id)
          .eq("id", data.id)
          .select("id")
          .maybeSingle();
        check(error, "update checklist");
        if (!row) throw new ActionError("This checklist no longer exists.");
        id = data.id;
      } else {
        const { data: row, error } = await supabase
          .from("setup_templates")
          .insert({ company_id: ctx.company.id, name: data.name, description: data.description })
          .select("id")
          .single();
        check(error, "create checklist");
        id = row!.id;
      }
      await replaceTemplateItems(supabase, ctx.company.id, id, data.items);
    },
  });
  if (result.status === "success" && id) {
    redirect(`/w/${slugOf(formData)}/new-staff/templates?saved=1`);
  }
  return result;
}

export async function setSetupTemplateArchived(_prev: FormState, formData: FormData) {
  const archive = formData.get("archive") === "true";
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: idSchema,
    successMessage: archive ? "Checklist archived." : "Checklist restored.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("setup_templates")
        .update({ archived_at: archive ? new Date().toISOString() : null })
        .eq("company_id", ctx.company.id)
        .eq("id", data.id);
      check(error, "archive checklist");
    },
  });
}

// ---------------------------------------------------------------------------
// Setups (managers)
// ---------------------------------------------------------------------------
export async function startSetup(_prev: FormState, formData: FormData) {
  let employeeId: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "staff.manage",
    schema: startSetupSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "advanced_onboarding");
      const { error } = await supabase.rpc("start_staff_setup", {
        p_employee: data.employeeId,
        // null starts an empty checklist (the generated type doesn't know the argument is optional).
        p_template: data.templateId as string,
        p_start_date: data.startDate,
        p_title: data.title ?? undefined,
      });
      check(error, "start setup");
      employeeId = data.employeeId;
    },
  });
  if (result.status === "success" && employeeId) {
    redirect(`/w/${slugOf(formData)}/staff/${employeeId}?tab=setup&started=1`);
  }
  return result;
}

export async function addSetupItem(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: setupItemSchema,
    successMessage: "Item added.",
    run: async ({ ctx, data, supabase }) => {
      const isDocument = data.kind === "document";
      const { data: last } = await supabase
        .from("staff_setup_items")
        .select("position")
        .eq("company_id", ctx.company.id)
        .eq("setup_id", data.setupId)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();
      // employee_id is filled in by the database from the setup.
      const { error } = await supabase.from("staff_setup_items").insert({
        company_id: ctx.company.id,
        setup_id: data.setupId,
        position: (last?.position ?? -1) + 1,
        title: data.title,
        details: data.details,
        owner: isDocument ? "staff" : data.owner,
        kind: data.kind,
        due_date: data.dueDate,
        required: data.required,
        document_category: isDocument ? (data.documentCategory ?? "other") : null,
      } as TablesInsert<"staff_setup_items">);
      check(error, "add setup item");
    },
  });
}

export async function setSetupItemStatus(_prev: FormState, formData: FormData) {
  const status = String(formData.get("status") ?? "");
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: itemStatusSchema,
    successMessage:
      status === "done"
        ? "Marked as done."
        : status === "skipped"
          ? "Marked as not needed."
          : "Item reopened.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("set_setup_item_status", {
        p_item: data.id,
        p_status: data.status,
        p_note: data.note ?? undefined,
      });
      check(error, "update setup item");
    },
  });
}

export async function cancelSetup(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: idSchema,
    successMessage: "Setup cancelled.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_staff_setup", { p_setup: data.id });
      check(error, "cancel setup");
    },
  });
}

// ---------------------------------------------------------------------------
// The new staff member (staff portal)
// ---------------------------------------------------------------------------
export async function completeMySetupItem(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: idSchema,
    successMessage: "Done. Nice work.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("complete_my_setup_item", { p_item: data.id });
      check(error, "complete setup item");
    },
  });
}

/**
 * Step 1 of a requested document: a signed upload URL into the staff member's
 * own folder. The storage policy only allows it while a document request for
 * them is open, so this can't be used to upload anything else.
 */
export async function prepareSetupUpload(input: {
  slug: string;
  itemId: string;
  fileName: string;
  size: number;
  type: string;
}): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  const ctx = await getTenant(input.slug);
  if (!ctx) return { ok: false, message: "This business account isn't available." };
  if (!z.uuid().safeParse(input.itemId).success) return { ok: false, message: "Unknown item." };
  if (!(ALLOWED_FILE_TYPES as readonly string[]).includes(input.type)) {
    return { ok: false, message: "Upload a PDF, Word document or photo (JPG, PNG or WebP)." };
  }
  if (input.size <= 0 || input.size > MAX_FILE_BYTES) {
    return { ok: false, message: "Files can be up to 10 MB." };
  }
  const supabase = await createClient();
  const { data: item, error: itemError } = await supabase
    .from("staff_setup_items")
    .select("employee_id, kind, status, employees!inner(member_id)")
    .eq("company_id", ctx.company.id)
    .eq("id", input.itemId)
    .maybeSingle();
  if (itemError || !item) return { ok: false, message: "This item isn't available any more." };
  const ownerMember = (item.employees as unknown as { member_id: string | null }).member_id;
  if (ownerMember !== ctx.memberId || item.kind !== "document" || item.status !== "pending") {
    return { ok: false, message: "This item isn't waiting for a document." };
  }
  const safe =
    input.fileName
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-80) || "document";
  const path = `${ctx.company.id}/${item.employee_id}/${randomUUID()}-${safe}`;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[staff-setup] signed upload failed", { message: error?.message });
    return { ok: false, message: "We couldn't prepare the upload. Please try again." };
  }
  return { ok: true, path, url: data.signedUrl };
}

/** Step 2: record the uploaded file on the staff record and hand it in for review. */
export async function submitSetupDocument(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: submitDocumentSchema,
    successMessage: "Uploaded. Your manager will check it.",
    run: async ({ ctx, data, supabase }) => {
      const { data: item, error: itemError } = await supabase
        .from("staff_setup_items")
        .select("employee_id, document_category")
        .eq("company_id", ctx.company.id)
        .eq("id", data.itemId)
        .maybeSingle();
      check(itemError, "load setup item");
      if (!item) throw new ActionError("This item isn't available any more.");
      if (!data.path.startsWith(`${ctx.company.id}/${item.employee_id}/`)) {
        throw new ActionError("That upload doesn't belong to you.");
      }
      const folder = data.path.slice(0, data.path.lastIndexOf("/"));
      const file = data.path.slice(data.path.lastIndexOf("/") + 1);
      const { data: found, error: listError } = await supabase.storage
        .from(BUCKET)
        .list(folder, { search: file, limit: 1 });
      const object = found?.find((o) => o.name === file);
      if (listError || !object)
        throw new ActionError("We couldn't find the uploaded file. Please try again.");
      const meta = (object.metadata ?? {}) as { size?: number; mimetype?: string };
      const { data: doc, error } = await supabase
        .from("employee_documents")
        .insert({
          company_id: ctx.company.id,
          employee_id: item.employee_id,
          category: item.document_category ?? "other",
          name: data.name,
          storage_path: data.path,
          size_bytes: Number(meta.size ?? 0) || 1,
          content_type: meta.mimetype ?? null,
        })
        .select("id")
        .single();
      if (error && /storage_limit_exceeded/.test(error.message)) {
        throw new ActionError(userMessageFor(error));
      }
      check(error, "save requested document");
      const { error: submitError } = await supabase.rpc("submit_setup_document", {
        p_item: data.itemId,
        p_document: doc!.id,
      });
      check(submitError, "submit requested document");
    },
  });
}
