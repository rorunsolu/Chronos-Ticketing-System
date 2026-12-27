import type { ReactNode } from "react";
import type { AuthError, Session, User } from "@supabase/supabase-js";

// Shared component and icon types used across the application.
export type FunctionComponent = React.ReactElement | null;

export type HeroIconSVGProps = React.PropsWithoutRef<
  React.SVGProps<SVGSVGElement>
> &
  React.RefAttributes<SVGSVGElement>;
export type IconProps = HeroIconSVGProps & {
  title?: string;
  titleId?: string;
};
export type Heroicon = React.FC<IconProps>;

// Auth context contract for session state and authentication handlers.
export interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  signInUser: (
    email: string,
    password: string,
  ) => Promise<
    | {
        sucesses: boolean;
        error: AuthError;
        data?: undefined;
      }
    | {
        error?: undefined;
        sucesses: boolean;
        data: { user: User | null; session: Session | null };
      }
  >;
  // Redirects to Google; on success the browser leaves the page, so the
  // promise only resolves with a value when the redirect couldn't start.
  signInWithGoogle: () => Promise<{ sucesses: boolean; error?: AuthError }>;
  // Supabase anonymous sign-in (D-41). On success the new session reaches
  // `session` through onAuthStateChange, and App.tsx routes to / (the dashboard).
  signInAsGuest: () => Promise<{ sucesses: boolean; error?: AuthError }>;
  signOut: () => Promise<void>;
  // Change the signed-in user's password (D-46). With Supabase's "Secure
  // password change" on, sessions over 24 hours old fail with error code
  // reauthentication_needed: call sendReauthenticationCode, then call this
  // again with the emailed code as `nonce`. Supabase's "Require current
  // password" is also on, so `currentPassword` is always needed.
  updatePassword: (
    password: string,
    currentPassword: string,
    nonce?: string,
  ) => Promise<{ sucesses: boolean; error?: AuthError }>;
  // Emails the signed-in user a one-time code to use as updatePassword's nonce
  sendReauthenticationCode: () => Promise<{
    sucesses: boolean;
    error?: AuthError;
  }>;
  signUpUser: (
    email: string,
    password: string,
    name: string,
  ) => Promise<
    | {
        sucesses: boolean;
        error: AuthError;
        data?: undefined;
      }
    | {
        error?: undefined;
        sucesses: boolean;
        data: { user: User | null; session: Session | null };
      }
  >;
}

export interface AuthContextProviderProps {
  children: ReactNode;
}

export type Ticket = {
  id: string;
  title: string;
  description: string;

  status: TicketStatus;
  priority: TicketPriority;

  assigned_to: string | null;
  // Joined from users by GET /api/tickets(/:id); null when unassigned or the assignee has no name
  assignee_name: string | null;

  created_by: string;
  created_at: string;
  updated_at: string;

  sla_policy_id: string | null;

  first_responded_at: string | null;
  response_due_at: string | null;
  resolution_due_at: string | null;
};

// GET /api/tickets/:id. Keep in sync with TicketDetail in ticketService.ts.
export type TicketDetail = Ticket & {
  // Name of the user who created the ticket; null if they have no name
  requester_name: string | null;
};

// One row of GET /api/tickets (dashboard table). Keep in sync with TicketListRow in ticketService.ts.
export type TicketListRow = TicketDetail & {
  // SLA window lengths from the ticket's policy; null if it has no policy
  first_response_minutes: number | null;
  resolution_minutes: number | null;
  // Latest comment; null when there are no comments
  last_comment_at: string | null;
  last_comment_perm_level: PermLevel | null;
};

export type TicketStatus =
  | "open"
  | "in_progress"
  | "pending"
  | "resolved"
  | "closed";

export type TicketPriority = "low" | "medium" | "high" | "urgent";

export type PermLevel = "user" | "agent" | "admin";

// GET /api/users/assignable: agents and admins a ticket can be assigned to (D-31)
export type AssignableUser = { id: string; name: string };

export type TicketComment = {
  id: string;
  message: string;
  created_at: string;
  created_by: string;
  ticket_id: string; //FIXME do i even need this
  author_name: string | null; // joined from users by GET /comments
};

export type TicketHistoryEntry = {
  // maybe have a page on the account page where u can see your history of actions?
  id: string;
  ticket_id: string;
  actor_id: string;
  actor_name: string;
  actor_perm_level: string;
  action_type: ticketHistoryAction;
  created_at: string;
  // Rows written before D-02 have an older flat shape, hence the Record fallback
  changed_fields: ChangedFields | Record<string, unknown>; // NOT NULL (D-05)
};

// D-19: shape of ticket_history.changed_fields (keep in sync with ticketHistoryService.ts)
export type FieldChange<T> = { from: T; to: T };
export type UserRef = { id: string; name: string };

export type ChangedFields =
  // Field edits: one field per entry (D-04)
  | { title: FieldChange<string> }
  | { description: FieldChange<string> }
  | { status: FieldChange<TicketStatus> } // status_changed, closed, reopened
  | { priority: FieldChange<TicketPriority> }
  | { assigned_to: FieldChange<UserRef | null> } // assigned, unassigned
  // Events that aren't a field edit
  | { comment_id: string; message: string } // commented
  | Record<string, never>; // created: {}

export type ticketHistoryAction =
  | "created"
  | "updated"
  | "assigned"
  | "unassigned"
  | "status_changed"
  | "priority_changed"
  | "commented"
  | "closed"
  | "reopened";
