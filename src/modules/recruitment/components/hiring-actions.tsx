"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarPlusIcon,
  CheckIcon,
  CopyIcon,
  MessageSquarePlusIcon,
  StarIcon,
  UserPlusIcon,
} from "lucide-react";
import { ActionButton, ActionDialog } from "@/components/action-forms";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/overlays";
import {
  MOVABLE_STAGES,
  RECOMMENDATIONS,
  STAGES,
  type ApplicantStage,
  type OpeningStatus,
  type Recommendation,
} from "@/lib/copy/recruitment";
import { cn } from "@/lib/utils";
import {
  addApplicant,
  addApplicantNote,
  cancelInterview,
  deleteApplicant,
  hireApplicant,
  moveApplicant,
  prepareManualCvUpload,
  rateApplicant,
  recordFeedback,
  scheduleInterview,
  setOpeningStatus,
} from "../server/actions";
import { PersonFields } from "./apply-form";
import { CvForm } from "./cv-form";

// ---------------------------------------------------------------------------
// Openings
// ---------------------------------------------------------------------------
export function OpeningStatusButtons({
  slug,
  id,
  status,
}: {
  slug: string;
  id: string;
  status: OpeningStatus;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "open" ? (
        <ActionButton
          action={setOpeningStatus}
          hidden={{ slug, id, status: "open" }}
          variant="default"
          size="default"
        >
          {status === "closed" ? "Open again" : "Start taking applications"}
        </ActionButton>
      ) : (
        <ActionButton
          action={setOpeningStatus}
          hidden={{ slug, id, status: "closed" }}
          size="default"
          confirm="Close applications? The link stops working. Applicants already in stay here."
        >
          Close applications
        </ActionButton>
      )}
    </div>
  );
}

export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          toast.success("Link copied.");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Couldn't copy. Select the link and copy it yourself.");
        }
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy link"}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Applicants
// ---------------------------------------------------------------------------
export function AddApplicantDialog({ slug, openingId }: { slug: string; openingId: string }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setKey((k) => k + 1);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <UserPlusIcon /> Add applicant
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add an applicant</DialogTitle>
          <DialogDescription>
            For someone who applied in person, by email or through a friend.
          </DialogDescription>
        </DialogHeader>
        <CvForm
          key={key}
          action={addApplicant}
          prepare={(file) => prepareManualCvUpload({ slug, openingId, ...file })}
          hidden={{ slug, openingId }}
          submitLabel="Add applicant"
          pendingLabel="Adding…"
        >
          {(state) => <PersonFields state={state} emailRequired={false} />}
        </CvForm>
      </DialogContent>
    </Dialog>
  );
}

export function StageButtons({
  slug,
  id,
  stage,
}: {
  slug: string;
  id: string;
  stage: ApplicantStage;
}) {
  if (stage === "hired") return null;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Move to stage">
      {MOVABLE_STAGES.filter((s) => s !== stage).map((s) => (
        <ActionButton
          key={s}
          action={moveApplicant}
          hidden={{ slug, id, stage: s }}
          variant={s === "rejected" ? "ghost" : "outline"}
        >
          {STAGES[s].label}
        </ActionButton>
      ))}
    </div>
  );
}

export function RatingControl({
  slug,
  id,
  rating,
}: {
  slug: string;
  id: string;
  rating: number | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function rate(value: number) {
    setPending(true);
    const data = new FormData();
    data.set("slug", slug);
    data.set("id", id);
    data.set("rating", String(value === rating ? 0 : value));
    const result = await rateApplicant({ status: "idle" }, data);
    setPending(false);
    if (result.status === "error") toast.error(result.message ?? "Couldn't save the rating.");
    else router.refresh();
  }
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={pending}
          aria-pressed={rating !== null && n <= rating}
          aria-label={`${n} out of 5`}
          onClick={() => rate(n)}
          className="text-muted-foreground hover:text-walnut p-0.5 disabled:opacity-50"
        >
          <StarIcon
            className={cn("size-5", rating !== null && n <= rating && "fill-primary text-walnut")}
          />
        </button>
      ))}
    </div>
  );
}

export function NoteDialog({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionDialog
      title="Add a note"
      description="Only people who manage hiring see notes."
      action={addApplicantNote}
      hidden={{ slug, id }}
      submitLabel="Add note"
      trigger={
        <Button variant="outline" size="sm">
          <MessageSquarePlusIcon /> Add note
        </Button>
      }
    >
      {(state) => (
        <Field label="Note" htmlFor="text" error={state.fieldErrors?.text}>
          <Textarea id="text" name="text" rows={4} maxLength={2000} />
        </Field>
      )}
    </ActionDialog>
  );
}

export function DeleteApplicantButton({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionButton
      action={deleteApplicant}
      hidden={{ slug, id }}
      variant="ghost"
      confirm="Delete this applicant, their CV and their history? Do this when they ask you to remove their details. It can't be undone."
    >
      Delete applicant
    </ActionButton>
  );
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------
export function ScheduleInterviewDialog({
  slug,
  id,
  members,
}: {
  slug: string;
  id: string;
  members: { id: string; name: string }[];
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <ActionDialog
      title="Arrange an interview"
      description="Interviewers you choose are told in WOHKAH and can record their feedback."
      action={scheduleInterview}
      hidden={{ slug, id, interviewers: chosen.join(",") }}
      submitLabel="Arrange interview"
      trigger={
        <Button size="sm">
          <CalendarPlusIcon /> Arrange interview
        </Button>
      }
    >
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Date" htmlFor="date" error={state.fieldErrors?.date}>
              <Input id="date" name="date" type="date" />
            </Field>
            <Field label="Time" htmlFor="time" error={state.fieldErrors?.time}>
              <Input id="time" name="time" type="time" defaultValue="10:00" />
            </Field>
            <Field label="Length" htmlFor="duration" error={state.fieldErrors?.duration}>
              <NativeSelect id="duration" name="duration" defaultValue="30">
                {[15, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? "" : "s"}`}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field
            label="Where (optional)"
            htmlFor="location"
            hint="An address, a phone call or a video link."
            error={state.fieldErrors?.location}
          >
            <Input id="location" name="location" maxLength={300} />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Interviewers (optional)</legend>
            <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border">
              {members.map((m) => (
                <li key={m.id}>
                  <label className="hover:bg-subtle/60 flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={chosen.includes(m.id)}
                      onChange={(e) =>
                        setChosen((c) =>
                          e.target.checked ? [...c, m.id] : c.filter((x) => x !== m.id),
                        )
                      }
                      className="size-4 accent-[var(--brand-yellow)]"
                    />
                    {m.name}
                  </label>
                </li>
              ))}
            </ul>
            {state.fieldErrors?.interviewers ? (
              <p role="alert" className="text-destructive text-xs font-medium">
                {state.fieldErrors.interviewers}
              </p>
            ) : null}
          </fieldset>
        </>
      )}
    </ActionDialog>
  );
}

export function CancelInterviewButton({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionButton
      action={cancelInterview}
      hidden={{ slug, id }}
      variant="ghost"
      confirm="Cancel this interview? Tell the applicant yourself."
    >
      Cancel
    </ActionButton>
  );
}

export function FeedbackDialog({
  slug,
  interviewId,
  existing,
}: {
  slug: string;
  interviewId: string;
  existing?: { recommendation: Recommendation; rating: number | null; notes: string | null };
}) {
  return (
    <ActionDialog
      title="Your interview feedback"
      description="Your recommendation and notes are seen by people who manage hiring."
      action={recordFeedback}
      hidden={{ slug, id: interviewId }}
      submitLabel="Save feedback"
      trigger={
        <Button size="sm" variant={existing ? "outline" : "default"}>
          {existing ? "Change feedback" : "Give feedback"}
        </Button>
      }
    >
      {(state) => (
        <>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Should we hire them?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(RECOMMENDATIONS) as Recommendation[]).map((r) => (
                <label
                  key={r}
                  className="has-[:checked]:border-walnut has-[:checked]:bg-primary/10 flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <input
                    type="radio"
                    name="recommendation"
                    value={r}
                    defaultChecked={existing?.recommendation === r}
                    className="accent-[var(--brand-yellow)]"
                  />
                  {RECOMMENDATIONS[r].label}
                </label>
              ))}
            </div>
            {state.fieldErrors?.recommendation ? (
              <p role="alert" className="text-destructive text-xs font-medium">
                {state.fieldErrors.recommendation}
              </p>
            ) : null}
          </fieldset>
          <Field label="Score out of 5 (optional)" htmlFor="rating">
            <NativeSelect id="rating" name="rating" defaultValue={existing?.rating ?? ""}>
              <option value="">No score</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Notes (optional)" htmlFor="notes" error={state.fieldErrors?.notes}>
            <Textarea
              id="notes"
              name="notes"
              rows={4}
              maxLength={4000}
              defaultValue={existing?.notes ?? ""}
            />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

// ---------------------------------------------------------------------------
// Hire
// ---------------------------------------------------------------------------
export function HireDialog({
  slug,
  id,
  jobTitle,
  defaultStart,
}: {
  slug: string;
  id: string;
  jobTitle: string;
  defaultStart: string;
}) {
  return (
    <ActionDialog
      title="Hire this applicant"
      description="This adds them to your staff with their name and contact details. Next you can start their new staff setup and invite them to the staff portal."
      action={hireApplicant}
      hidden={{ slug, id }}
      submitLabel="Hire and add to staff"
      trigger={
        <Button>
          <UserPlusIcon /> Hire
        </Button>
      }
    >
      {(state) => (
        <>
          <Field label="Start date" htmlFor="startDate" error={state.fieldErrors?.startDate}>
            <Input id="startDate" name="startDate" type="date" defaultValue={defaultStart} />
          </Field>
          <Field label="Job title" htmlFor="jobTitle" error={state.fieldErrors?.jobTitle}>
            <Input id="jobTitle" name="jobTitle" defaultValue={jobTitle} maxLength={100} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}
