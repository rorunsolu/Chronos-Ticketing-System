import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  // Renamed: the page component below is also called Ticket, and the clash
  // made App.tsx's default import resolve to the type (TS1485)
  type Ticket as TicketType,
  type AssignableUser,
  type PermLevel,
  type TicketComment,
  type TicketDetail,
  type TicketHistoryEntry,
} from "@/common/types";
import { getSelectableStatuses, isStaff } from "@/common/ticketRules";
import { formatDateTime } from "@/common/utilities";
import { describeAction, describeChanges } from "@/common/historyFormat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { useState } from "react";

// export type updationPayload = {
//   title?: string;
//   description?: string;
//   priority?: string;
//   status?: string;
// };

// Placeholder cards for the Comments and History lists
function EntryListSkeleton() {
  return (
    <div
      className="space-y-3"
      aria-busy="true"
    >
      {Array.from({ length: 3 }, (_, i) => (
        <div
          key={i}
          className="space-y-2 rounded-md border border-input p-3"
        >
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

// Read-only line under the heading. updated_at moves on edits, closing and
// assignment, but not on comments.
function TicketMeta({
  ticket,
}: {
  ticket: Pick<TicketDetail, "requester_name" | "created_at" | "updated_at">;
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span>Submitted by {ticket.requester_name ?? "Unknown"}</span>
      <span>Created {formatDateTime(ticket.created_at)}</span>
      <span>Last updated {formatDateTime(ticket.updated_at)}</span>
    </div>
  );
}

// Same layout as the loaded page: details form, then comments and history
function TicketSkeleton() {
  return (
    <div
      className="p-6 space-y-6"
      aria-busy="true"
      aria-label="Loading ticket"
    >
      <div className="rounded-lg border border-input bg-background p-6">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="mt-2 h-4 w-full max-w-md" />
        <Separator className="my-4" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="space-y-2"
              >
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {["Comments", "History"].map((heading) => (
          <div
            key={heading}
            className="rounded-lg border border-input bg-background p-4"
          >
            <h3 className="font-semibold mb-2">{heading}</h3>
            <EntryListSkeleton />
          </div>
        ))}
      </div>
    </div>
  );
}

const Ticket = () => {
  const queryClient = useQueryClient();

  const { session } = useAuth();
  const { id } = useParams<Pick<TicketType, "id">>();
  const navigate = useNavigate();

  // Back to the previous page if it was inside the app; react-router stores the
  // history position in `idx`. Opened directly (idx 0) → go to the tickets list.
  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate("/tickets");
  };

  const [message, setMessage] = useState("");
  // Only the fields the user has edited. Anything not in here shows the server
  // value (see title/description/priority/status below), so a refetch can't
  // overwrite unsaved edits and there's nothing to copy into state on load.
  const [draft, setDraft] = useState<
    Partial<Pick<TicketType, "title" | "description" | "priority" | "status">>
  >({});

  // Ability to add comments based on roles/owner/creator
  // Clicking on comment author should navigate to their profile

  const fetchTicketInfo = async () => {
    const response = await fetch(`/api/tickets/${id}`, {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch ticket info");
    }

    return response.json();
  };

  const createTicketComment = async () => {
    const response = await fetch(`/api/tickets/${id}/comments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to create ticket comment");
    }
  };

  const fetchTicketComments = async () => {
    const response = await fetch(`/api/tickets/${id}/comments`, {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch ticket info");
    }

    return response.json();
  };

  // Same request and query key as the sidebar, so this usually comes from the cache
  const fetchProfile = async (): Promise<{ perm_level: PermLevel }> => {
    const response = await fetch("/api/profile", {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch profile");
    }

    return response.json();
  };

  const fetchTicketHistory = async () => {
    const response = await fetch(`/api/tickets/${id}/history`, {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch ticket info");
    }

    return response.json();
  };

  const updateTicketInfo = async () => {
    const updationPayload: Record<string, any> = {};

    if (title !== ticketInfo.title) updationPayload.title = title;
    if (description !== ticketInfo.description)
      updationPayload.description = description;
    if (priority !== ticketInfo.priority) updationPayload.priority = priority;
    if (status !== ticketInfo.status) updationPayload.status = status;
    if (Object.keys(updationPayload).length === 0)
      return { updationPayload: null };

    const response = await fetch(`/api/tickets/${id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updationPayload),
    });

    if (!response.ok) {
      // The backend explains 403s (e.g. "Closed tickets can't be edited", D-03)
      const body = await response.json().catch(() => null);
      throw new Error(body?.message ?? "Failed to update ticket info");
    }

    const json = await response.json();
    return { json, updationPayload };
  };

  const closeTicket = async () => {
    const response = await fetch(`/api/tickets/${id}/close`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.message ?? "Failed to close ticket");
    }

    return response.json();
  };

  // Staff only (D-31): the options for the "Assigned to" picker
  const fetchAssignableUsers = async (): Promise<AssignableUser[]> => {
    const response = await fetch("/api/users/assignable", {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch assignable users");
    }

    return response.json();
  };

  // assigneeId null = unassign. Saves straight away, like "Close ticket" (D-35)
  const assignTicket = async (assigneeId: string | null) => {
    const response = await fetch(`/api/tickets/${id}/assign`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ assigneeId }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.message ?? "Failed to assign ticket");
    }

    return response.json();
  };

  // Flow

  // 1. User triggers a mutation
  // 1.a Comment is made
  // 1.b Ticket is updated

  // 2. Mutation runs a function
  // 2.a commentMutation runs createTicketComment
  // 2.b ticketUpdateMutation runs updateTicketInfo

  // 3. Said functions sends/gets data to/from backend
  // 3.a createTicketComment sends comment to backend
  // 3.b updateTicketInfo sends updates to backend

  // 4. If successful, mutation can trigger and optional action
  // 4.a commentMutation clears message/comment local state/field
  // 4.b both invalidate queries
  // History is written by the backend in the same transaction as the update/comment (D-02),
  // so here we only refetch it.

  // The draft is cleared only after the ticket has been refetched; clearing it
  // first would flash the old values until the refetch lands.
  const ticketUpdateMutation = useMutation({
    mutationFn: updateTicketInfo,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["ticketHistory", id] });
      await queryClient.invalidateQueries({ queryKey: ["ticketInfo", id] });
      setDraft({});
    },
  });

  const closeMutation = useMutation({
    mutationFn: closeTicket,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["ticketHistory", id] });
      await queryClient.invalidateQueries({ queryKey: ["ticketInfo", id] });
      // Closed tickets can't be edited (D-03), so unsaved edits are discarded
      setDraft({});
    },
  });

  const assignMutation = useMutation({
    mutationFn: assignTicket,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticketInfo", id] });
      queryClient.invalidateQueries({ queryKey: ["ticketHistory", id] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: createTicketComment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticketComments", id] });
      queryClient.invalidateQueries({ queryKey: ["ticketHistory", id] });
      setMessage("");
    },
  });

  const {
    data: ticketHistory,
    isLoading: historyLoading,
    error: historyError,
  } = useQuery({
    queryKey: ["ticketHistory", id],
    queryFn: fetchTicketHistory,
    enabled: !!session?.access_token && !!id,
  });

  const {
    data: ticketInfo,
    isLoading: ticketLoading,
    error: ticketError,
  } = useQuery({
    queryKey: ["ticketInfo", id],
    queryFn: fetchTicketInfo,
    enabled: !!session?.access_token && !!id,
  });

  const {
    data: comments,
    isLoading: commentsLoading,
    error: commentsError,
  } = useQuery({
    queryKey: ["ticketComments", id],
    queryFn: fetchTicketComments,
    enabled: !!session?.access_token && !!id,
  });

  // Decides which status options to show (D-03)
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: !!session?.access_token,
  });

  const canAssign = isStaff(profile?.perm_level);

  const { data: assignableUsers } = useQuery({
    queryKey: ["assignableUsers"],
    queryFn: fetchAssignableUsers,
    enabled: !!session?.access_token && canAssign,
  });

  // What the form shows: the user's edit if there is one, otherwise the server value
  const title = draft.title ?? ticketInfo?.title;
  const description = draft.description ?? ticketInfo?.description;
  const priority = draft.priority ?? ticketInfo?.priority;
  const status = draft.status ?? ticketInfo?.status;

  // FIXME: Updating the prio does not set action type to priority_changed
  // FIXME: Do i even need this to happen? The history tree can just use the json from changed_fields to manipulate the data shown in the UI?
  // FIXMED: History cards not displaying correct info

  // Only the ticket itself blocks the page. Comments and history load in
  // their own panels below, each with its own skeleton.
  if (ticketLoading) return <TicketSkeleton />;
  if (ticketError) return <p>Error: {ticketError.message}</p>;

  const isUnchanged =
    title === ticketInfo.title &&
    description === ticketInfo.description &&
    priority === ticketInfo.priority &&
    status === ticketInfo.status;

  // `items` lets the trigger show a name instead of the raw UUID. The current
  // assignee is added if they're no longer an agent/admin, so it still shows a name.
  const UNASSIGNED = "unassigned";
  const assigneeOptions = [
    { value: UNASSIGNED, label: "Unassigned" },
    ...(assignableUsers ?? []).map((u) => ({ value: u.id, label: u.name })),
  ];
  if (
    ticketInfo.assigned_to &&
    !assigneeOptions.some((o) => o.value === ticketInfo.assigned_to)
  ) {
    assigneeOptions.push({
      value: ticketInfo.assigned_to,
      label: ticketInfo.assignee_name ?? "Unknown",
    });
  }

  return (
    <div className="p-6 space-y-6">
      <div className="rounded-lg border border-input bg-background p-6">
        <h2 className="text-lg font-semibold">Ticket Details</h2>
        <TicketMeta ticket={ticketInfo} />
        <Separator className="my-4" />

        <form className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-4">
            <Field>
              <FieldLabel>Title</FieldLabel>
              <Input
                value={title}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, title: e.target.value }))
                }
                placeholder="Ticket title"
              />
            </Field>

            <Field>
              <FieldLabel>Description</FieldLabel>
              <Textarea
                value={description}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, description: e.target.value }))
                }
                rows={4}
              />
            </Field>
          </div>

          <div className="space-y-4">
            <Field>
              <FieldLabel>Priority</FieldLabel>
              <Select
                value={priority}
                // Base UI passes null when the selection is cleared; ignore that
                onValueChange={(v) =>
                  v && setDraft((d) => ({ ...d, priority: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>Status</FieldLabel>
              <Select
                value={status}
                onValueChange={(v) =>
                  v && setDraft((d) => ({ ...d, status: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {getSelectableStatuses(
                    profile?.perm_level,
                    ticketInfo.status,
                  ).map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>Assigned to</FieldLabel>
              {canAssign ? (
                <Select
                  items={assigneeOptions}
                  value={ticketInfo.assigned_to ?? UNASSIGNED}
                  onValueChange={(v) =>
                    v && assignMutation.mutate(v === UNASSIGNED ? null : v)
                  }
                  disabled={assignMutation.isPending}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select assignee" />
                  </SelectTrigger>
                  <SelectContent>
                    {assigneeOptions.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                // Users can see who's working their ticket but not change it (D-31)
                <p className="text-sm">
                  {ticketInfo.assigned_to
                    ? (ticketInfo.assignee_name ?? "Unknown")
                    : "Unassigned"}
                </p>
              )}
              {assignMutation.error && (
                <p className="text-sm text-destructive">
                  {assignMutation.error.message}
                </p>
              )}
            </Field>

            <div className="flex justify-end mt-2">
              <Button
                type="button"
                variant="outline"
                onClick={goBack}
              >
                Go back
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="ml-2"
                onClick={() => closeMutation.mutate()}
                disabled={
                  ticketInfo.status === "closed" || closeMutation.isPending
                }
              >
                {closeMutation.isPending ? "Closing..." : "Close ticket"}
              </Button>
              <Button
                className="ml-2"
                onClick={() => ticketUpdateMutation.mutate()}
                disabled={isUnchanged || ticketUpdateMutation.isPending}
              >
                {ticketUpdateMutation.isPending ? "Updating..." : "Update"}
              </Button>
            </div>
            {(ticketUpdateMutation.error || closeMutation.error) && (
              <p className="text-sm text-destructive text-right">
                {(ticketUpdateMutation.error ?? closeMutation.error)?.message}
              </p>
            )}
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border border-input bg-background p-4">
          <h3 className="font-semibold mb-2">Comments</h3>
          {commentsError && <p>Error loading comments</p>}

          <div className="space-y-3">
            {commentsLoading ? (
              <EntryListSkeleton />
            ) : (comments ?? []).length === 0 ? (
              <p>No comments yet</p>
            ) : (
              (comments ?? []).map((comment: TicketComment) => (
                <article
                  key={comment.id}
                  className="rounded-md border border-input bg-input/30 p-3"
                >
                  <p className="font-medium">
                    {comment.author_name ?? "Unknown"}
                  </p>
                  <p className="mb-1">{comment.message}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(comment.created_at)}
                  </p>
                </article>
              ))
            )}
          </div>

          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              commentMutation.mutate();
            }}
          >
            <Field>
              <Textarea
                placeholder="Write a comment..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
              />
            </Field>
            <div className="flex justify-end mt-2">
              <Button type="submit">Submit</Button>
            </div>
          </form>
        </div>

        <div className="rounded-lg border border-input bg-background p-4">
          <h3 className="font-semibold mb-2">History</h3>
          {historyError && <p>Error loading history</p>}

          <div className="space-y-3">
            {historyLoading ? (
              <EntryListSkeleton />
            ) : (ticketHistory ?? []).length === 0 ? (
              <p>No history yet</p>
            ) : (
              (ticketHistory ?? []).map((entry: TicketHistoryEntry) => (
                <article
                  key={entry.id}
                  className="rounded-md border border-input bg-input/30 p-3"
                >
                  <p className="font-medium">
                    {entry.actor_name}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      {describeAction(entry.action_type)}
                    </span>
                  </p>
                  {describeChanges(entry.changed_fields).map((line) => (
                    <p
                      key={line}
                      className="text-sm break-words"
                    >
                      {line}
                    </p>
                  ))}
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(entry.created_at)}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Ticket;
