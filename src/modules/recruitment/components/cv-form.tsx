"use client";

import { useActionState, useRef, useState } from "react";
import { FileUpIcon, XIcon } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { initialFormState, type FormState } from "@/lib/forms";
import { CV_HINT, CV_TYPES } from "@/lib/copy/recruitment";

type Prepare = (file: {
  fileName: string;
  size: number;
  type: string;
}) => Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }>;

/**
 * A form with an optional CV. The CV goes straight to private storage through
 * a one-time upload link first, then the form is sent with the file's path.
 */
export function CvForm({
  action,
  prepare,
  hidden,
  submitLabel,
  pendingLabel = "Sending…",
  cvLabel = "CV (optional)",
  onSuccess,
  children,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  prepare: Prepare;
  hidden: Record<string, string>;
  submitLabel: string;
  pendingLabel?: string;
  cvLabel?: string;
  onSuccess?: (state: FormState) => void;
  children: (state: FormState) => React.ReactNode;
}) {
  const [state, formAction] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await action(prev, data);
    if (result.status === "success") onSuccess?.(result);
    return result;
  }, initialFormState);
  const [file, setFile] = useState<File | null>(null);
  const [path, setPath] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function beforeSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!file || path) return; // no CV, or already uploaded: send the form
    event.preventDefault();
    setError(null);
    setUploading(true);
    try {
      const prepared = await prepare({ fileName: file.name, size: file.size, type: file.type });
      if (!prepared.ok) {
        setError(prepared.message);
        return;
      }
      const res = await fetch(prepared.url, {
        method: "PUT",
        headers: { "content-type": file.type, "x-upsert": "false" },
        body: file,
      });
      if (!res.ok) {
        setError("The CV didn't upload. Check your connection and try again.");
        return;
      }
      setPath(prepared.path);
      queueMicrotask(() => formRef.current?.requestSubmit());
    } finally {
      setUploading(false);
    }
  }

  const cvError = error ?? state.fieldErrors?.cvPath;
  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={beforeSubmit}
      className="grid gap-4"
      noValidate
    >
      {state.status === "error" ? <FormMessage state={state} /> : null}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="cvPath" value={path} />
      <input type="hidden" name="cvName" value={file?.name ?? ""} />
      {children(state)}
      <div className="grid gap-1.5">
        <span className="text-sm font-medium" id="cv-label">
          {cvLabel}
        </span>
        {file ? (
          <div className="bg-subtle/50 flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
            <FileUpIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              aria-label="Remove the CV"
              onClick={() => {
                setFile(null);
                setPath("");
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              <XIcon className="size-4" />
            </button>
          </div>
        ) : null}
        <input
          ref={inputRef}
          id="cv"
          type="file"
          aria-labelledby="cv-label"
          aria-describedby="cv-hint"
          accept={CV_TYPES.join(",")}
          className={
            file
              ? "sr-only"
              : "file:bg-subtle file:text-walnut text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-2 file:font-semibold"
          }
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPath("");
            setError(null);
          }}
        />
        <p id="cv-hint" className="text-muted-foreground text-xs">
          {CV_HINT}
        </p>
        {cvError ? (
          <p role="alert" className="text-destructive text-xs font-medium">
            {cvError}
          </p>
        ) : null}
      </div>
      <div className="flex justify-end border-t pt-4">
        <SubmitButton pendingLabel={pendingLabel} disabled={uploading}>
          {uploading ? "Uploading CV…" : submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
