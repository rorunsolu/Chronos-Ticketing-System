import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";
import type {
  AssignableUser,
  PermLevel,
  Ticket,
  TicketPriority,
} from "@/common/types";
import { isStaff } from "@/common/ticketRules";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const PRIORITY_OPTIONS: { value: TicketPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const UNASSIGNED = "unassigned";

type NewTicketInput = {
  title: string;
  description: string;
  priority: TicketPriority;
  assigneeId: string | null;
};

// assignError is set when the ticket was created but the follow-up assign call failed
type CreateResult = { ticket: Ticket; assignError: string | null };

type NewTicketDialogProps = {
  // The button that opens the dialog
  trigger: ReactElement;
};

const NewTicketDialog = ({ trigger }: NewTicketDialogProps) => {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [assigneeId, setAssigneeId] = useState<string>(UNASSIGNED);

  const authHeaders = {
    Authorization: `Bearer ${session?.access_token}`,
    "Content-Type": "application/json",
  };

  const fetchProfile = async (): Promise<{ perm_level: PermLevel }> => {
    const response = await fetch("/api/profile", { headers: authHeaders });
    if (!response.ok) throw new Error("Failed to fetch profile");
    return response.json();
  };

  // Staff only (D-31)
  const fetchAssignableUsers = async (): Promise<AssignableUser[]> => {
    const response = await fetch("/api/users/assignable", {
      headers: authHeaders,
    });
    if (!response.ok) throw new Error("Failed to fetch assignable users");
    return response.json();
  };

  // Two calls: create, then assign with the existing endpoint so its permission
  // checks and "assigned" history entry are reused. Not atomic: if the assign
  // call fails the ticket still exists, so report it instead of throwing (a
  // retry would create a duplicate ticket).
  const createTicket = async (input: NewTicketInput): Promise<CreateResult> => {
    const response = await fetch("/api/tickets", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        title: input.title,
        description: input.description,
        priority: input.priority,
      }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.message ?? "Failed to create ticket");
    }

    const ticket: Ticket = await response.json();
    if (!input.assigneeId) return { ticket, assignError: null };

    const assignResponse = await fetch(`/api/tickets/${ticket.id}/assign`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ assigneeId: input.assigneeId }),
    });

    if (!assignResponse.ok) {
      const body = await assignResponse.json().catch(() => null);
      return {
        ticket,
        assignError: body?.message ?? "Failed to assign ticket",
      };
    }

    return { ticket, assignError: null };
  };

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: !!session?.access_token,
  });

  const canAssign = isStaff(profile?.perm_level);

  const { data: assignableUsers } = useQuery({
    queryKey: ["assignableUsers"],
    queryFn: fetchAssignableUsers,
    enabled: !!session?.access_token && canAssign && open,
  });

  const resetFields = () => {
    setTitle("");
    setDescription("");
    setPriority("medium");
    setAssigneeId(UNASSIGNED);
  };

  const mutation = useMutation({
    mutationFn: createTicket,
    onSuccess: async ({ assignError }) => {
      await queryClient.invalidateQueries({ queryKey: ["tickets"] });
      // Keep the dialog open on a partial failure so the message is seen
      if (!assignError) {
        setOpen(false);
        resetFields();
      }
    },
  });

  const handleOpenChange = (nextOpen: boolean) => {
    // Don't close mid-request; the result would be lost
    if (!nextOpen && mutation.isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) {
      resetFields();
      mutation.reset();
    }
  };

  const createdTicket = mutation.data?.assignError ? mutation.data : null;
  const isIncomplete = !title.trim() || !description.trim();

  const assigneeOptions = [
    { value: UNASSIGNED, label: "Leave unassigned" },
    ...(assignableUsers ?? []).map((u) => ({ value: u.id, label: u.name })),
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogTrigger render={trigger} />

      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isIncomplete || mutation.isPending || createdTicket) return;
            mutation.mutate({
              title: title.trim(),
              description: description.trim(),
              priority,
              assigneeId:
                canAssign && assigneeId !== UNASSIGNED ? assigneeId : null,
            });
          }}
        >
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="text-base">New ticket</DialogTitle>
            <DialogDescription>
              The SLA timer starts as soon as the ticket is created.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-5 px-6 pb-6">
            <Field>
              <FieldLabel htmlFor="new-ticket-title">Title</FieldLabel>
              <Input
                id="new-ticket-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Short summary of the issue"
                disabled={!!createdTicket}
                autoFocus
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="new-ticket-description">
                Description
              </FieldLabel>
              <Textarea
                id="new-ticket-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue"
                rows={4}
                disabled={!!createdTicket}
              />
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel>Priority</FieldLabel>
                <Select
                  items={PRIORITY_OPTIONS}
                  value={priority}
                  // Base UI passes null when the selection is cleared; ignore that
                  onValueChange={(v) => v && setPriority(v as TicketPriority)}
                  disabled={!!createdTicket}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select priority" />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((option) => (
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

              {/* Only agents/admins can assign (D-31) */}
              {canAssign && (
                <Field>
                  <FieldLabel>Assignee</FieldLabel>
                  <Select
                    // `items` makes the trigger show a name instead of the UUID
                    items={assigneeOptions}
                    value={assigneeId}
                    onValueChange={(v) => v && setAssigneeId(v)}
                    disabled={!!createdTicket}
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
                </Field>
              )}
            </div>

            {mutation.error && (
              <p className="text-sm text-destructive">
                {mutation.error.message}
              </p>
            )}
            {createdTicket && (
              <p className="text-sm text-destructive">
                The ticket was created but couldn't be assigned:{" "}
                {createdTicket.assignError}. You can assign it from the ticket
                page.
              </p>
            )}
          </FieldGroup>

          <DialogFooter className="rounded-b-xl border-t bg-muted/50 px-6 py-4">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                />
              }
            >
              {createdTicket ? "Close" : "Cancel"}
            </DialogClose>

            {createdTicket ? (
              <Button
                type="button"
                onClick={() => {
                  const ticketId = createdTicket.ticket.id;
                  handleOpenChange(false);
                  navigate(`/ticket/${ticketId}`);
                }}
              >
                Open ticket
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={isIncomplete || mutation.isPending}
              >
                {mutation.isPending ? "Creating..." : "Create ticket"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default NewTicketDialog;
