import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  createColumnHelper,
  FlexRender,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { AlarmClockOff, MoreHorizontal, Timer, UserRound } from "lucide-react";

import type { TicketListRow, TicketStatus } from "@/common/types";
import { compareBySla, formatSlaDuration, getSlaInfo } from "@/common/sla";
import {
  EMPTY_FILTERS,
  getFacetCounts,
  matchesFilters,
  type TicketFilters,
} from "@/common/ticketFilters";
import {
  isAwaitingReply,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from "@/common/ticketRules";
import { formatRelativeTime, shortTicketId } from "@/common/utilities";
import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import TicketTableToolbar, {
  type AssigneeOption,
} from "@/components/TicketTableToolbar";

// Ticket table (DASHBOARD_REQUIREMENTS.md). Two variants (D-38):
// - "helpdesk": the dashboard table, agents/admins only (D-23)
// - "mine": the My Tickets page. No row selection, no Requester column (it's
//   always you), no Assignee filter and no "awaiting reply" cues, which are
//   agent-side ideas.
// Read-only and ungrouped so far. Grouping and inline edits come later.

export type TicketTableVariant = "helpdesk" | "mine";

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

const PRIORITY_STYLE = Object.fromEntries(
  PRIORITY_OPTIONS.map((option) => [option.value, option]),
) as Record<TicketListRow["priority"], (typeof PRIORITY_OPTIONS)[number]>;

const STATUS_STYLE: Record<TicketStatus, string> = {
  open: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  in_progress: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  pending: "bg-amber-400/15 text-amber-700 dark:text-amber-400",
  resolved: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  closed: "bg-muted text-muted-foreground",
};

const STATUS_LABEL = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.label]),
) as Record<TicketStatus, string>;

function initials(name: string | null) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function Person({ name }: { name: string | null }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar size="sm">
        <AvatarFallback>{initials(name)}</AvatarFallback>
      </Avatar>
      <span className="truncate">{name ?? "Unknown"}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cells that tick
// ---------------------------------------------------------------------------

// Ticket title, short ID and last activity. Re-renders once a minute.
// `showAwaiting` highlights tickets an agent still needs to answer.
function TicketCell({
  ticket,
  showAwaiting,
}: {
  ticket: TicketListRow;
  showAwaiting: boolean;
}) {
  const now = useNow(60_000);
  const awaiting = showAwaiting && isAwaitingReply(ticket);
  const activity = ticket.last_comment_at
    ? `${ticket.last_comment_perm_level === "user" ? "Requester" : "Agent"} ${formatRelativeTime(ticket.last_comment_at, now)}`
    : `Opened ${formatRelativeTime(ticket.created_at, now)}`;

  return (
    <div className="flex max-w-80 flex-col gap-0.5">
      <Link
        to={`/ticket/${ticket.id}`}
        className="truncate font-medium hover:underline"
      >
        {ticket.title}
      </Link>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="font-mono">{shortTicketId(ticket.id)}</span>
        <span>·</span>
        <span
          className={cn(
            "flex items-center gap-1",
            awaiting && "text-orange-600 dark:text-orange-400",
          )}
        >
          {awaiting && <span className="size-1.5 rounded-full bg-current" />}
          {activity}
        </span>
      </div>
    </div>
  );
}

// Countdown + progress bar. Re-renders every second via the shared clock.
function SlaCell({ ticket }: { ticket: TicketListRow }) {
  const now = useNow();
  const sla = getSlaInfo(ticket, now);

  if (sla.state === "resolved") {
    return <span className="text-sm text-muted-foreground">Stopped</span>;
  }
  if (sla.msLeft === null) {
    return <span className="text-sm text-muted-foreground">No SLA</span>;
  }

  const overdue = sla.state === "overdue";
  const percent =
    sla.fractionUsed === null ? null : Math.round(sla.fractionUsed * 100);
  const Icon = overdue ? AlarmClockOff : Timer;

  return (
    <div className="flex w-44 flex-col gap-1">
      <div
        className={cn(
          "flex items-center gap-1.5 text-sm font-medium tabular-nums",
          overdue && "text-orange-600 dark:text-orange-400",
        )}
      >
        <Icon className="size-4 shrink-0" />
        {formatSlaDuration(sla.msLeft)} {overdue ? "overdue" : "left"}
      </div>
      {percent !== null && (
        <div className="flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full",
                overdue
                  ? "bg-orange-500"
                  : sla.state === "due_soon"
                    ? "bg-yellow-400"
                    : "bg-foreground/70",
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
            {percent}%
          </span>
        </div>
      )}
      {/* D-20: say which deadline is counting down */}
      <span className="text-xs text-muted-foreground">
        {sla.target === "response" ? "Response" : "Resolution"}
      </span>
    </div>
  );
}

function RowActions({ ticketId }: { ticketId: string }) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Ticket actions"
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => navigate(`/ticket/${ticketId}`)}>
          Open ticket
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

const features = tableFeatures({ rowSelectionFeature });

const columnHelper = createColumnHelper<typeof features, TicketListRow>();

const selectColumn = columnHelper.display({
  id: "select",
  header: ({ table }) => (
    <Checkbox
      checked={table.getIsAllRowsSelected()}
      indeterminate={
        table.getIsSomeRowsSelected() && !table.getIsAllRowsSelected()
      }
      onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
      aria-label="Select all"
    />
  ),
  cell: ({ row }) => (
    <Checkbox
      checked={row.getIsSelected()}
      onCheckedChange={(value) => row.toggleSelected(!!value)}
      aria-label="Select row"
    />
  ),
});

const requesterColumn = columnHelper.accessor("requester_name", {
  header: "Requester",
  cell: ({ getValue }) => <Person name={getValue()} />,
});

const ticketColumn = (showAwaiting: boolean) =>
  columnHelper.accessor("title", {
    header: "Ticket",
    cell: ({ row }) => (
      <TicketCell
        ticket={row.original}
        showAwaiting={showAwaiting}
      />
    ),
  });

// Columns both variants share, after the Ticket column
const sharedColumns = [
  columnHelper.accessor("priority", {
    header: "Priority",
    cell: ({ getValue }) => {
      const style = PRIORITY_STYLE[getValue()];
      return (
        <span
          className={cn(
            "flex items-center gap-2 text-sm font-medium",
            style.text,
          )}
        >
          <span className={cn("size-2 rounded-full", style.dot)} />
          {style.label}
        </span>
      );
    },
  }),
  columnHelper.display({
    id: "sla",
    header: "SLA",
    cell: ({ row }) => <SlaCell ticket={row.original} />,
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => (
      <Badge className={STATUS_STYLE[getValue()]}>
        {STATUS_LABEL[getValue()]}
      </Badge>
    ),
  }),
  columnHelper.accessor("assignee_name", {
    header: "Assignee",
    cell: ({ row }) =>
      row.original.assigned_to ? (
        <Person name={row.original.assignee_name} />
      ) : (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="flex size-6 items-center justify-center rounded-full border border-dashed">
            <UserRound className="size-3.5" />
          </span>
          Unassigned
        </div>
      ),
  }),
  columnHelper.display({
    id: "actions",
    header: () => null,
    cell: ({ row }) => <RowActions ticketId={row.original.id} />,
  }),
] as const;

const COLUMNS = {
  helpdesk: columnHelper.columns([
    selectColumn,
    ticketColumn(true),
    requesterColumn,
    ...sharedColumns,
  ]),
  mine: columnHelper.columns([ticketColumn(false), ...sharedColumns]),
};

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

export default function TicketTable({
  tickets,
  variant = "helpdesk",
}: {
  tickets: TicketListRow[];
  variant?: TicketTableVariant;
}) {
  const helpdesk = variant === "helpdesk";
  const columns = COLUMNS[variant];
  const [rowSelection, setRowSelection] = useState({});
  // One filter state for every control (§4)
  const [filters, setFilters] = useState<TicketFilters>(EMPTY_FILTERS);

  // Filtering runs here, before the table, with the same pure function the
  // faceted counts use (ticketFilters.ts). Then least time left first;
  // resolved/closed last. No clock needed (see compareBySla).
  const data = useMemo(
    () =>
      tickets
        .filter((ticket) => matchesFilters(ticket, filters))
        .sort(compareBySla),
    [tickets, filters],
  );

  const counts = useMemo(
    () => getFacetCounts(tickets, filters),
    [tickets, filters],
  );

  // Assignee filter options: everyone currently assigned a ticket, by name
  const assigneeOptions = useMemo(() => {
    const byId = new Map<string, AssigneeOption>();
    for (const ticket of tickets) {
      if (ticket.assigned_to && !byId.has(ticket.assigned_to)) {
        byId.set(ticket.assigned_to, {
          id: ticket.assigned_to,
          name: ticket.assignee_name ?? "Unknown",
        });
      }
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [tickets]);

  const table = useTable({
    features,
    data,
    columns,
    state: { rowSelection },
    getRowId: (row) => row.id,
    enableRowSelection: helpdesk,
    onRowSelectionChange: setRowSelection,
  });

  const rows = table.getRowModel().rows;

  return (
    <div className="flex flex-col">
      <TicketTableToolbar
        filters={filters}
        onChange={setFilters}
        counts={counts}
        assigneeOptions={assigneeOptions}
        variant={variant}
      />
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead
                  key={header.id}
                  colSpan={header.colSpan}
                >
                  {header.isPlaceholder ? null : (
                    <FlexRender header={header} />
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        {/* Keep the checkbox column narrow; "mine" starts with Ticket instead */}
        <TableBody
          className={cn(helpdesk && "**:data-[slot=table-cell]:first:w-8")}
        >
          {rows.length ? (
            rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() && "selected"}
              >
                {row.getAllCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className="py-3"
                  >
                    <FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                {tickets.length > 0
                  ? "No tickets match these filters."
                  : helpdesk
                    ? "No tickets."
                    : "You haven't raised any tickets yet."}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="border-t px-2 py-3 text-sm text-muted-foreground">
        Showing {rows.length} of {tickets.length} tickets
      </div>
    </div>
  );
}
