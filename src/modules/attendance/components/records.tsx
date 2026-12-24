import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Badge, Card, CardContent } from "@/components/ui/display";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { ATTENDANCE_COPY, FLAG_LABELS, RECORD_STATUS, durationLabel } from "@/lib/copy/attendance";
import { workedMs, type AttendanceRecord, type MonthSummary } from "../lib";

export function timeIn(iso: string | null, timeZone: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

export const recordDuration = workedMs;

export function StatusBadge({ record }: { record: AttendanceRecord }) {
  const s = RECORD_STATUS[record.status] ?? { label: record.status, variant: "neutral" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export function Flags({ record }: { record: AttendanceRecord }) {
  return (
    <span className="flex flex-wrap gap-1">
      {record.source === "manual" || record.source === "correction" ? (
        <Badge variant="neutral">{ATTENDANCE_COPY.manualBadge}</Badge>
      ) : null}
      {record.flags
        .filter((f) => f !== "missed_clock_out")
        .map((f) => (
          <Badge key={f} variant={f === "corrected" ? "neutral" : "warning"}>
            {f === "late" && record.late_minutes
              ? `Late ${durationLabel(record.late_minutes * 60_000)}`
              : f === "left_early" && record.early_minutes
                ? `Left ${durationLabel(record.early_minutes * 60_000)} early`
                : (FLAG_LABELS[f] ?? f)}
          </Badge>
        ))}
    </span>
  );
}

export function MonthNav({
  month,
  hrefFor,
  current,
}: {
  month: string;
  hrefFor: (m: string) => string;
  current: string;
}) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const prev = new Date(Date.UTC(y, m - 2, 1));
  const next = new Date(Date.UTC(y, m, 1));
  const fmt = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return (
    <nav aria-label="Month" className="flex items-center gap-2">
      <Link
        href={hrefFor(fmt(prev))}
        className="hover:bg-subtle rounded-md p-1.5"
        aria-label="Previous month"
      >
        <ChevronLeftIcon className="size-4" />
      </Link>
      <span className="min-w-36 text-center font-medium">{label}</span>
      {month < current ? (
        <Link
          href={hrefFor(fmt(next))}
          className="hover:bg-subtle rounded-md p-1.5"
          aria-label="Next month"
        >
          <ChevronRightIcon className="size-4" />
        </Link>
      ) : (
        <span className="size-7" />
      )}
    </nav>
  );
}

export function SummaryCards({
  summary,
  withSchedule = false,
}: {
  summary: MonthSummary;
  withSchedule?: boolean;
}) {
  const items = [
    { label: "Days worked", value: String(summary.daysWorked) },
    { label: "Hours worked", value: durationLabel(summary.totalMs) },
    { label: "Average day", value: summary.averageMs ? durationLabel(summary.averageMs) : "—" },
    withSchedule
      ? { label: "Late arrivals", value: String(summary.lateDays) }
      : { label: "Didn't clock out", value: String(summary.missedClockOut) },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label}>
          <CardContent className="grid gap-1 p-4">
            <span className="text-muted-foreground text-xs">{i.label}</span>
            <span className="text-xl font-semibold">{i.value}</span>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function RecordsTable({
  records,
  locations,
  timeZone,
  photos,
}: {
  records: AttendanceRecord[];
  locations: Map<string, string>;
  timeZone: string;
  photos?: Map<string, string>;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Day</TableHead>
          <TableHead>In</TableHead>
          <TableHead>Out</TableHead>
          <TableHead className="hidden sm:table-cell">Time worked</TableHead>
          <TableHead className="hidden md:table-cell">Where</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((r) => {
          const ms = recordDuration(r);
          const inPhoto = r.in_photo_path ? photos?.get(r.in_photo_path) : undefined;
          const outPhoto = r.out_photo_path ? photos?.get(r.out_photo_path) : undefined;
          return (
            <TableRow key={r.id}>
              <TableCell className="whitespace-nowrap">
                {formatDate(r.work_date, { weekday: "short", day: "numeric", month: "short" })}
              </TableCell>
              <TableCell>
                {timeIn(r.clock_in_at, timeZone)}
                {inPhoto ? <PhotoLink href={inPhoto} label="clock-in photo" /> : null}
              </TableCell>
              <TableCell>
                {timeIn(r.clock_out_at, timeZone)}
                {outPhoto ? <PhotoLink href={outPhoto} label="clock-out photo" /> : null}
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {ms === null ? "—" : durationLabel(ms)}
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {(r.in_location_id && locations.get(r.in_location_id)) || "—"}
                {r.note ? <p className="text-muted-foreground text-xs">{r.note}</p> : null}
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-1">
                  <StatusBadge record={r} />
                  <Flags record={r} />
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function PhotoLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary ml-1 text-xs underline"
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden>Photo</span>
    </a>
  );
}
