"use client";

import { useRef, useState, useTransition } from "react";
import {
  CameraIcon,
  CoffeeIcon,
  LoaderCircleIcon,
  LogInIcon,
  LogOutIcon,
  MapPinIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { ATTENDANCE_COPY, LOCATION_NOTICE } from "@/lib/copy/attendance";
import {
  acceptLocationNotice,
  clockAttendance,
  prepareClockPhoto,
  takeBreak,
} from "../server/actions";

export function LocationNotice({ slug }: { slug: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <section
      aria-labelledby="location-notice"
      className="bg-surface grid gap-4 rounded-xl border p-5"
    >
      <h2 id="location-notice" className="text-lg font-semibold">
        {LOCATION_NOTICE.title}
      </h2>
      <ul className="text-muted-foreground grid list-disc gap-2 pl-5 text-sm">
        {LOCATION_NOTICE.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      <div>
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await acceptLocationNotice(slug);
              if (!r.ok) setError(r.message);
            })
          }
        >
          {LOCATION_NOTICE.accept}
        </Button>
      </div>
    </section>
  );
}

type Position = { latitude: number; longitude: number; accuracy: number };

function currentPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser can't share its location. Try another browser or phone."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracy: p.coords.accuracy,
        }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location access is blocked. Allow location for this site in your browser settings, then try again."
              : err.code === err.TIMEOUT
                ? "Finding your location took too long. Step outside or near a window and try again."
                : "We couldn't read your location. Turn on location and try again.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 25_000, maximumAge: 0 },
    );
  });
}

/** Shrink a camera photo to at most 800 px on its longest side, as JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.8),
  );
}

/**
 * The clock button. Kept mounted in one place on the clock screen (action
 * changes from "in" to "out" to null when the day is done), so the
 * confirmation stays visible after the page refreshes.
 */
export function ClockButton({
  slug,
  action,
  requirePhoto,
}: {
  slug: string;
  action: "in" | "out" | null;
  requirePhoto: boolean;
}) {
  const [step, setStep] = useState<"idle" | "photo" | "locating" | "sending">("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  // Kept across retries of the same attempt, so a repeated request counts once.
  const requestId = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function uploadPhoto(blob: Blob): Promise<string> {
    const prepared = await prepareClockPhoto({ slug, size: blob.size, type: "image/jpeg" });
    if (!prepared.ok) throw new Error(prepared.message);
    const res = await fetch(prepared.url, {
      method: "PUT",
      headers: { "content-type": "image/jpeg", "x-upsert": "false" },
      body: blob,
    });
    if (!res.ok) throw new Error("The photo didn't upload. Check your connection and try again.");
    return prepared.path;
  }

  async function go() {
    if (!action) return;
    setError(null);
    setDone(null);
    if (requirePhoto && !photo) {
      fileRef.current?.click();
      return;
    }
    requestId.current ??= crypto.randomUUID();
    try {
      setStep("locating");
      const pos = await currentPosition();
      setStep("sending");
      const photoPath = requirePhoto && photo ? await uploadPhoto(photo) : null;
      const r = await clockAttendance({
        slug,
        action,
        latitude: pos.latitude,
        longitude: pos.longitude,
        accuracy: pos.accuracy,
        requestId: requestId.current,
        photoPath,
      });
      if (r.ok) {
        requestId.current = null;
        setPhoto(null);
        const at = new Date(r.at).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
        });
        setDone(`${r.action === "in" ? "Clocked in" : "Clocked out"} at ${at}, ${r.location}.`);
      } else {
        // The server answered: this attempt is finished, a new tap is a new attempt.
        requestId.current = null;
        setPhoto(null);
        setError(r.message);
      }
    } catch (err) {
      setError(
        err instanceof Error && !/fetch|network/i.test(err.message)
          ? err.message
          : "We couldn't reach WOHKAH. Check your connection and try again.",
      );
    } finally {
      setStep("idle");
    }
  }

  const busy = step !== "idle";
  const Icon = action === "in" ? LogInIcon : LogOutIcon;
  const messages = (
    <div aria-live="polite">
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      {done ? <Alert variant="success">{done}</Alert> : null}
    </div>
  );
  if (!action) return messages;
  return (
    <div className="grid gap-3">
      {requirePhoto ? (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="user"
          className="sr-only"
          aria-label="Take a photo"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              setPhoto(await shrink(file));
            } catch {
              setError("We couldn't use that photo. Try again.");
            }
          }}
        />
      ) : null}
      <Button size="lg" className="h-14 text-base" disabled={busy} onClick={go}>
        {busy ? <LoaderCircleIcon className="animate-spin" /> : <Icon />}
        {step === "locating"
          ? "Checking your location…"
          : step === "sending"
            ? "Saving…"
            : requirePhoto && !photo
              ? `Take a photo to clock ${action}`
              : action === "in"
                ? "Clock in"
                : "Clock out"}
      </Button>
      {requirePhoto && photo && !busy ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CameraIcon className="size-4" /> Photo ready.{" "}
          <button type="button" className="underline" onClick={() => fileRef.current?.click()}>
            Retake
          </button>
        </p>
      ) : null}
      <p className="text-muted-foreground flex items-center gap-2 text-xs">
        <MapPinIcon className="size-3.5" /> {ATTENDANCE_COPY.reassurance}
      </p>
      {messages}
    </div>
  );
}

export function BreakButton({ slug, onBreak }: { slug: string; onBreak: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  async function go() {
    setError(null);
    setBusy(true);
    requestId.current ??= crypto.randomUUID();
    try {
      const pos = await currentPosition();
      const r = await takeBreak({
        slug,
        action: onBreak ? "end" : "start",
        latitude: pos.latitude,
        longitude: pos.longitude,
        accuracy: pos.accuracy,
        requestId: requestId.current,
      });
      requestId.current = null;
      if (!r.ok) setError(r.message);
    } catch (err) {
      setError(
        err instanceof Error && !/fetch|network/i.test(err.message)
          ? err.message
          : "We couldn't reach WOHKAH. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <Button variant="outline" disabled={busy} onClick={go}>
        {busy ? <LoaderCircleIcon className="animate-spin" /> : <CoffeeIcon />}
        {onBreak ? "End break" : "Start a break"}
      </Button>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
    </div>
  );
}
