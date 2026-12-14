import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import type { PermLevel, TicketListRow } from "@/common/types";
import { isFinishedStatus } from "@/common/sla";
import { isStaff } from "@/common/ticketRules";
import { useAuth } from "@/context/AuthContext";
import { ModeToggle } from "@/components/themeToggle";
import NewTicketDialog from "@/components/NewTicketDialog";
import SlaHealth from "@/components/SlaHealth";
import TicketTable from "@/components/TicketTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

// Agent dashboard: the "Help Desk" ticket table (DASHBOARD_REQUIREMENTS.md, D-25).
// SLA health bar + stat cards (SlaHealth) sit above the table.

const Dashboard = () => {
  const { session } = useAuth();
  const authHeaders = { Authorization: `Bearer ${session?.access_token}` };

  const fetchProfile = async (): Promise<{ perm_level: PermLevel }> => {
    const response = await fetch("/api/profile", { headers: authHeaders });
    if (!response.ok) throw new Error("Failed to fetch profile");
    return response.json();
  };

  const fetchTickets = async (): Promise<TicketListRow[]> => {
    const response = await fetch("/api/tickets", { headers: authHeaders });
    if (!response.ok) throw new Error("Failed to fetch tickets");
    return response.json();
  };

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: !!session?.access_token,
  });

  const staff = isStaff(profile?.perm_level);

  // Same key as the tickets list, so creating a ticket (which invalidates
  // ["tickets"]) refreshes this table too.
  const {
    data: tickets,
    isLoading: ticketsLoading,
    error,
  } = useQuery({
    queryKey: ["tickets"],
    queryFn: fetchTickets,
    enabled: !!session?.access_token && staff,
  });

  // D-28: "open" means still needs work, i.e. not resolved or closed
  const openCount =
    tickets?.filter((ticket) => !isFinishedStatus(ticket.status)).length ?? 0;

  const newTicketButton = (
    <NewTicketDialog
      trigger={
        <Button>
          <Plus />
          New ticket
        </Button>
      }
    />
  );

  let content;
  if (profileLoading) {
    content = <p className="text-muted-foreground">Loading…</p>;
  } else if (!staff) {
    // D-23: the table is for agents and admins; users keep their tickets list
    content = (
      <Card className="flex flex-col items-start gap-3 p-6">
        <p className="text-muted-foreground">
          The help desk table is for agents and admins.
        </p>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link to="/tickets" />}
        >
          View your tickets
        </Button>
      </Card>
    );
  } else if (ticketsLoading) {
    content = <p className="text-muted-foreground">Loading tickets…</p>;
  } else if (error || !tickets) {
    content = <p className="text-destructive">Error loading tickets.</p>;
  } else {
    content = (
      <>
        <SlaHealth tickets={tickets} />
        <Card className="gap-0 p-0">
          <TicketTable tickets={tickets} />
        </Card>
      </>
    );
  }

  return (
    <>
      <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b">
        <div className="flex w-full items-center gap-2 px-4 lg:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mx-2 h-4 data-vertical:self-auto"
          />
          <div className="ml-auto">
            <ModeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Help Desk</h1>
            {staff && tickets && (
              <p className="text-sm text-muted-foreground">
                {openCount} open {openCount === 1 ? "ticket" : "tickets"},
                sorted by time left on the SLA
              </p>
            )}
          </div>
          {newTicketButton}
        </div>

        {content}
      </main>
    </>
  );
};

export default Dashboard;
