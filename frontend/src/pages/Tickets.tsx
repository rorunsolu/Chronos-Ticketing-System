import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import type { TicketListRow } from "@/common/types";
import { useAuth } from "@/context/AuthContext";
import NewTicketDialog from "@/components/NewTicketDialog";
import { SiteHeader } from "@/components/site-header";
import TableSkeleton from "@/components/TableSkeleton";
import TicketTable from "@/components/TicketTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// My Tickets: tickets the signed-in person raised, for every permission
// level (D-38). Uses the dashboard table's "mine" variant.

const Tickets = () => {
  const { session } = useAuth();
  const userId = session?.user.id;

  const fetchTickets = async (): Promise<TicketListRow[]> => {
    const response = await fetch("/api/tickets", {
      headers: { Authorization: `Bearer ${session?.access_token}` },
    });
    if (!response.ok) throw new Error("Failed to fetch tickets");
    return response.json();
  };

  // Same key as the dashboard, so both share one cache entry and creating a
  // ticket (which invalidates ["tickets"]) refreshes both. The API already
  // returns only a user's own tickets; for agents/admins it returns every
  // ticket, so `select` keeps the ones they created. Display only: access
  // control stays on the backend.
  const {
    data: tickets,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["tickets"],
    queryFn: fetchTickets,
    enabled: !!session?.access_token,
    select: (rows) => rows.filter((ticket) => ticket.created_by === userId),
  });

  let content;
  if (isLoading) {
    content = <TableSkeleton />;
  } else if (error || !tickets) {
    content = <p className="text-destructive">Error loading tickets.</p>;
  } else {
    content = (
      <Card className="gap-0 p-0">
        <TicketTable
          tickets={tickets}
          variant="mine"
        />
      </Card>
    );
  }

  return (
    <>
      <SiteHeader />

      <main className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              My Tickets
            </h1>
            <p className="text-sm text-muted-foreground">
              Tickets you've raised, sorted by time left on the SLA
            </p>
          </div>
          <NewTicketDialog
            trigger={
              <Button>
                <Plus />
                New ticket
              </Button>
            }
          />
        </div>

        {content}
      </main>
    </>
  );
};

export default Tickets;
