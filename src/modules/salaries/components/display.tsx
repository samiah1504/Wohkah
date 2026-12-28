import { Badge } from "@/components/ui/display";
import { RUN_STATUS } from "@/lib/copy/salaries";
import { formatNaira } from "../lib";

export function RunStatus({ status }: { status: string }) {
  const s = RUN_STATUS[status] ?? RUN_STATUS.draft!;
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export function Money({ kobo, className }: { kobo: number; className?: string }) {
  return <span className={`tabular-nums ${className ?? ""}`}>{formatNaira(kobo)}</span>;
}

export function TotalsCards({
  items,
}: {
  items: { label: string; kobo?: number; value?: string; hint?: string }[];
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((t) => (
        <li key={t.label} className="bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-sm">{t.label}</p>
          <p className="font-heading text-2xl font-bold tabular-nums">
            {t.kobo !== undefined ? formatNaira(t.kobo) : t.value}
          </p>
          {t.hint ? <p className="text-muted-foreground text-xs">{t.hint}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Month links: previous · next (never beyond `max`). */
export function MonthLinks({
  href,
  prev,
  next,
  prevLabel,
  nextLabel,
}: {
  href: (period: string) => string;
  prev: string;
  next: string | null;
  prevLabel: string;
  nextLabel: string | null;
}) {
  return (
    <nav aria-label="Month" className="flex gap-4 text-sm">
      <a className="underline" href={href(prev)}>
        ← {prevLabel}
      </a>
      {next ? (
        <a className="underline" href={href(next)}>
          {nextLabel} →
        </a>
      ) : null}
    </nav>
  );
}
