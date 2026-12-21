"use server";

import { redirect } from "next/navigation";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { getTenant } from "@/lib/tenancy";
import { assertFeature, EntitlementError } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";
import { echoValues, errorState, type FormState } from "@/lib/forms";
import { assignSchema, formSchema, idSchema, readAnswers, reviewSchema } from "../schemas";
import { getAssignment } from "./queries";

const slugOf = (formData: FormData) => encodeURIComponent(String(formData.get("slug") ?? ""));

// ---------------------------------------------------------------------------
// Building forms
// ---------------------------------------------------------------------------
export async function saveForm(_prev: FormState, formData: FormData) {
  let saved = false;
  const result = await workspaceAction({
    formData,
    permission: "staff.manage",
    schema: formSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "advanced_onboarding");
      let id = data.id;
      // A form that saves to private details is always private.
      const isPrivate = data.isPrivate || data.fields.some((f) => f.mapsTo && f.mapsTo !== "phone");
      if (id) {
        const { data: row, error } = await supabase
          .from("forms")
          .update({ name: data.name, description: data.description, is_private: isPrivate })
          .eq("company_id", ctx.company.id)
          .eq("id", id)
          .select("id")
          .maybeSingle();
        check(error, "update form");
        if (!row) throw new ActionError("This form no longer exists.");
      } else {
        const { data: row, error } = await supabase
          .from("forms")
          .insert({
            company_id: ctx.company.id,
            name: data.name,
            description: data.description,
            is_private: isPrivate,
            starter_key: data.starterKey,
          })
          .select("id")
          .single();
        check(error, "create form");
        id = row!.id;
      }
      // Forms already sent keep their own copy of the questions, so replacing them is safe.
      const { error: delError } = await supabase
        .from("form_fields")
        .delete()
        .eq("company_id", ctx.company.id)
        .eq("form_id", id);
      check(delError, "clear form questions");
      const { error } = await supabase.from("form_fields").insert(
        data.fields.map((f, position) => ({
          company_id: ctx.company.id,
          form_id: id!,
          position,
          label: f.label,
          help: f.help,
          type: f.type,
          required: f.required,
          options: f.options,
          maps_to: f.mapsTo,
        })),
      );
      check(error, "save form questions");
      saved = true;
    },
  });
  if (saved) redirect(`/w/${slugOf(formData)}/forms/library?saved=1`);
  return result;
}

export async function setFormArchived(_prev: FormState, formData: FormData) {
  const archive = formData.get("archive") === "true";
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: idSchema,
    successMessage: archive ? "Form archived." : "Form restored.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("forms")
        .update({ archived_at: archive ? new Date().toISOString() : null })
        .eq("company_id", ctx.company.id)
        .eq("id", data.id);
      check(error, "archive form");
    },
  });
}

// ---------------------------------------------------------------------------
// Sending and reviewing
// ---------------------------------------------------------------------------
export async function assignForm(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: assignSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "advanced_onboarding");
      const { data: n, error } = await supabase.rpc("assign_form", {
        p_form: data.formId,
        p_employees: data.employeeIds,
        p_due: data.dueDate as string,
      });
      check(error, "send form");
      return {
        status: "success",
        message: `Sent to ${n} staff member${n === 1 ? "" : "s"}. They fill it in from the staff portal.`,
      };
    },
  });
}

export async function reviewForm(_prev: FormState, formData: FormData) {
  const approve = formData.get("approve") === "true";
  return workspaceAction({
    formData,
    schema: reviewSchema,
    successMessage: approve ? "Approved." : "Sent back to the staff member.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("review_form_response", {
        p_assignment: data.id,
        p_approve: data.approve,
        p_note: data.note as string,
      });
      check(error, "review form");
    },
  });
}

export async function cancelAssignment(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "staff.manage",
    schema: idSchema,
    successMessage: "Form withdrawn.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_form_assignment", { p_assignment: data.id });
      check(error, "withdraw form");
    },
  });
}

// ---------------------------------------------------------------------------
// The staff member fills it in
// ---------------------------------------------------------------------------
export async function submitForm(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = echoValues(formData);
  const ctx = await getTenant(String(formData.get("slug") ?? ""));
  if (!ctx) return errorState("This business account isn't available.", { values });
  const id = String(formData.get("id") ?? "");
  const assignment = await getAssignment(ctx, id);
  if (!assignment || (assignment.status !== "pending" && assignment.status !== "returned")) {
    return errorState("This form isn't open for answers.", { values });
  }
  const { answers, errors } = readAnswers(assignment.fields, formData);
  if (Object.keys(errors).length) {
    return errorState("Check the highlighted answers.", { fieldErrors: errors, values });
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("submit_form_response", {
      p_assignment: id,
      p_answers: answers,
    });
    check(error, "submit form");
  } catch (err) {
    if (err instanceof ActionError || err instanceof EntitlementError) {
      return errorState(err.message, { values });
    }
    throw err;
  }
  redirect(`/w/${slugOf(formData)}/me?tab=forms&sent=1`);
}
