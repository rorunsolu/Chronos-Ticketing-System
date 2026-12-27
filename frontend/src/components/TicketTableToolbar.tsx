import { Search, SlidersHorizontal, UserRound, X } from "lucide-react";

import type { TicketStatus } from "@/common/types";
import type { TicketTableVariant } from "@/components/TicketTable";
import {
  EMPTY_FILTERS,
  hasActiveFilters,
  UNASSIGNED,
  type FacetCounts,
  type TicketFilters,
} from "@/common/ticketFilters";
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from "@/common/ticketRules";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";

// Status tabs + filter toolbar above the dashboard table (DASHBOARD_REQUIREMENTS.md §2).
// Stateless: the table owns the single TicketFilters object.

export type AssigneeOption = { id: string; name: string };

type Props = {
  filters: TicketFilters;
  onChange: (filters: TicketFilters) => void;
  counts: FacetCounts;
  // Assignees that appear in the data, sorted by name
  assigneeOptions: AssigneeOption[];
  // "mine" (My Tickets) hides the Assignee filter and Awaiting reply toggle (D-38)
  variant: TicketTableVariant;
};

function toggleValue<T>(list: T[], value: T, on: boolean): T[] {
  return on ? [...list, value] : list.filter((item) => item !== value);
}

function Count({ value }: { value: number | undefined }) {
  return (
    <span className="min-w-5 rounded-md border border-primary/50 px-1.5 text-center text-xs leading-4 text-primary tabular-nums">
      {value ?? 0}
    </span>
  );
}

// Outline trigger button with a count of selected values
function FacetTrigger({
  icon: Icon,
  label,
  selected,
}: {
  icon: typeof SlidersHorizontal;
  label: string;
  selected: number;
}) {
  return (
    <DropdownMenuTrigger
      render={
        <Button
          variant="outline"
          className={cn(selected > 0 && "border-foreground/30")}
        />
      }
    >
      <Icon />
      {label}
      {selected > 0 && (
        <Badge
          variant="secondary"
          className="tabular-nums"
        >
          {selected}
        </Badge>
      )}
    </DropdownMenuTrigger>
  );
}

export default function TicketTableToolbar({
  filters,
  onChange,
  counts,
  assigneeOptions,
  variant,
}: Props) {
  const helpdesk = variant === "helpdesk";
  const set = (patch: Partial<TicketFilters>) =>
    onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-col">
      {/* Status tabs */}
      <Tabs
        value={filters.status}
        onValueChange={(value) =>
          set({ status: value as TicketStatus | "all" })
        }
        className="border-b px-4"
      >
        <TabsList
          variant="line"
          className="h-11"
        >
          <TabsTrigger
            value="all"
            className="flex-none px-2"
          >
            All <Count value={counts.status.all} />
          </TabsTrigger>
          {STATUS_OPTIONS.map((option) => (
            <TabsTrigger
              key={option.value}
              value={option.value}
              className="flex-none px-2"
            >
              {option.label} <Count value={counts.status[option.value]} />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder={
              helpdesk
                ? "Search title, ID or requester…"
                : "Search title or ID…"
            }
            aria-label="Search tickets"
            className="pl-8"
          />
        </div>

        {/* Priority facet */}
        <DropdownMenu>
          <FacetTrigger
            icon={SlidersHorizontal}
            label="Priority"
            selected={filters.priorities.length}
          />
          <DropdownMenuContent className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Priority</DropdownMenuLabel>
              {PRIORITY_OPTIONS.map((option) => (
                <DropdownMenuCheckboxItem
                  key={option.value}
                  checked={filters.priorities.includes(option.value)}
                  onCheckedChange={(on) =>
                    set({
                      priorities: toggleValue(
                        filters.priorities,
                        option.value,
                        on,
                      ),
                    })
                  }
                >
                  <span className={cn("size-2 rounded-full", option.dot)} />
                  {option.label}
                  <span className="ml-auto">
                    <Count value={counts.priority[option.value]} />
                  </span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
            {filters.priorities.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => set({ priorities: [] })}>
                  Clear priority filter
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Assignee facet */}
        {helpdesk && (
          <DropdownMenu>
            <FacetTrigger
              icon={UserRound}
              label="Assignee"
              selected={filters.assignees.length}
            />
            <DropdownMenuContent className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Assignee</DropdownMenuLabel>
                {[
                  { id: UNASSIGNED, name: "Unassigned" },
                  ...assigneeOptions,
                ].map((option) => (
                  <DropdownMenuCheckboxItem
                    key={option.id}
                    checked={filters.assignees.includes(option.id)}
                    onCheckedChange={(on) =>
                      set({
                        assignees: toggleValue(
                          filters.assignees,
                          option.id,
                          on,
                        ),
                      })
                    }
                  >
                    <span
                      className={cn(
                        "truncate",
                        option.id === UNASSIGNED && "text-muted-foreground",
                      )}
                    >
                      {option.name}
                    </span>
                    <span className="ml-auto">
                      <Count value={counts.assignee[option.id]} />
                    </span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
              {filters.assignees.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => set({ assignees: [] })}>
                    Clear assignee filter
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Awaiting reply: a Toggle drawn as a switch (Switch isn't installed) */}
        {helpdesk && (
          <Toggle
            variant="outline"
            pressed={filters.awaitingReply}
            onPressedChange={(pressed) => set({ awaitingReply: pressed })}
            className="gap-2 aria-pressed:bg-transparent"
          >
            <span className="relative h-4 w-7 rounded-full bg-muted-foreground/30 transition-colors group-aria-pressed/toggle:bg-primary">
              <span className="absolute top-0.5 left-0.5 size-3 rounded-full bg-background shadow-sm transition-transform group-aria-pressed/toggle:translate-x-3" />
            </span>
            Awaiting reply
            <Badge className="bg-orange-500/10 text-orange-600 tabular-nums dark:text-orange-400">
              {counts.awaitingReply}
            </Badge>
          </Toggle>
        )}

        {hasActiveFilters(filters) && (
          <Button
            variant="ghost"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            <X />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
