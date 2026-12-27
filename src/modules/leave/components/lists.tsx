import { Badge } from "@/components/ui/display";
import { formatDate } from "@/lib/dates";
import { LEAVE_STATUS, daysLabel } from "@/lib/copy/leave";

export function leaveDates(r: { start_date: string; end_date: string; half_day: boolean }) {
  if (r.half_day) return `${formatDate(r.start_date)} (half day)`;
  if (r.start_date === r.end_date) return formatDate(r.start_date);
  return `${formatDate(r.start_date)} – ${formatDate(r.end_date)}`;
}

export function LeaveStatus({ status }: { status: string }) {
  const s = LEAVE_STATUS[status] ?? LEAVE_STATUS.pending!;
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export function LeaveSummary({
  r,
  typeName,
}: {
  r: { start_date: string; end_date: string; half_day: boolean; days: number };
  typeName: string;
}) {
  return (
    <>
      <strong>{typeName}</strong>, {leaveDates(r)}{" "}
      <span className="text-muted-foreground">({daysLabel(r.days)})</span>
    </>
  );
}

/** Balance cards for one person. */
export function BalanceCards({
  items,
}: {
  items: {
    id: string;
    name: string;
    balance: number;
    pending: number;
    granted: number;
    carried: number;
  }[];
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {items.map((b) => (
        <li key={b.id} className="bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-sm">{b.name}</p>
          <p className="font-heading text-3xl font-bold">{b.balance - b.pending}</p>
          <p className="text-muted-foreground text-xs">
            days left of {b.granted + b.carried}
            {b.carried ? ` (including ${b.carried} carried over)` : ""}
            {b.pending ? `; ${daysLabel(b.pending)} waiting for approval` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
