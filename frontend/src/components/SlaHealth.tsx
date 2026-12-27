import type { TicketListRow } from "@/common/types";
import { countBySlaState, type SlaState } from "@/common/sla";
import { useNow } from "@/hooks/useNow";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// SLA health bar + stat cards above the dashboard table (D-26).
// Display only: no click-to-filter. The Resolved segment and "Resolved this
// week" card are deferred until there's a backend count (D-37).

type ActiveState = Exclude<SlaState, "resolved">;

const BUCKETS: {
  state: ActiveState;
  label: string;
  hint: string;
  color: string;
}[] = [
  {
    state: "overdue",
    label: "Overdue",
    hint: "Past the SLA target",
    color: "bg-orange-500",
  },
  {
    state: "due_soon",
    label: "Due soon",
    // D-22: a share of the SLA window, not a fixed number of hours
    hint: "Under 25% of SLA time left",
    color: "bg-yellow-400",
  },
  {
    state: "on_schedule",
    label: "On schedule",
    hint: "Plenty of time left",
    color: "bg-sky-500",
  },
];

// Same shape as SlaHealth, shown while tickets load
export function SlaHealthSkeleton() {
  return (
    <Card aria-hidden>
      <CardHeader>
        <CardTitle>SLA health</CardTitle>
      </CardHeader>
      <CardContent className="gap-4">
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="grid gap-3 sm:grid-cols-3">
          {BUCKETS.map(({ state }) => (
            <div
              key={state}
              className="flex flex-col gap-2 rounded-lg border px-3 py-2"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function SlaHealth({ tickets }: { tickets: TicketListRow[] }) {
  // Same 1 s clock as the SLA cells, so a ticket moves bucket here at the
  // same moment its row does.
  const now = useNow();
  const counts = countBySlaState(tickets, now);
  const total = BUCKETS.reduce((sum, { state }) => sum + counts[state], 0);

  const summary = BUCKETS.map(
    ({ state, label }) => `${counts[state]} ${label.toLowerCase()}`,
  ).join(", ");

  return (
    <Card>
      <CardHeader>
        <CardTitle>SLA health</CardTitle>
      </CardHeader>
      <CardContent className="gap-4">
        {/* One segment per bucket, width proportional to its count */}
        <div role="img" aria-label={summary} className="flex h-2 gap-1">
          {total === 0 ? (
            <div className="flex-1 rounded-full bg-muted" />
          ) : (
            BUCKETS.filter(({ state }) => counts[state] > 0).map(
              ({ state, label, color }) => (
                <div
                  key={state}
                  title={`${label}: ${counts[state]}`}
                  className={cn("rounded-full", color)}
                  style={{ flexGrow: counts[state] }}
                />
              ),
            )
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {BUCKETS.map(({ state, label, hint, color }) => (
            <div
              key={state}
              className="flex flex-col gap-1 rounded-lg border px-3 py-2"
            >
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <span className={cn("size-2 rounded-full", color)} />
                {label}
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-semibold tabular-nums">
                  {counts[state]}
                </span>
                <span className="text-sm text-muted-foreground">{hint}</span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
