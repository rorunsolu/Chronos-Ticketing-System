import { useQuery } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { BadgeCheckIcon, UserIcon } from "lucide-react";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PermLevel } from "@/common/types";
import { formatDateTime } from "@/common/utilities";

// The current user's public.users row, from GET /api/profile
type Profile = {
  id: string;
  name: string | null;
  email: string | null;
  perm_level: PermLevel;
  created_at: string;
};

const PERM_LEVEL_LABELS: Record<PermLevel, string> = {
  user: "User",
  agent: "Agent",
  admin: "Admin",
};

const PROVIDER_LABELS: Record<string, string> = {
  email: "Email and password",
  google: "Google",
};

// How the user signs in, from the Supabase auth user (not public.users).
// A user who linked Google to an email account has both providers.
function signInMethodLabel(user: User): string {
  if (user.is_anonymous) return "Guest";
  const providers: string[] = user.app_metadata.providers ?? [];
  if (providers.length === 0) return "Unknown";
  return providers.map((p) => PROVIDER_LABELS[p] ?? p).join(" and ");
}

// One label/value row in a details card
function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-4 px-(--card-spacing) py-3 sm:grid-cols-[minmax(0,11rem)_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function DetailsCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card
      size="sm"
      className="gap-0 pb-0"
    >
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <dl className="divide-y">{children}</dl>
    </Card>
  );
}

// Same layout as the loaded page: avatar and name, then the two cards
function AccountSkeleton() {
  return (
    <>
      <SiteHeader />
      <main
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 lg:p-6"
        aria-busy="true"
        aria-label="Loading your account"
      >
        <section className="flex flex-col items-center gap-2 py-10">
          <Skeleton className="size-24 rounded-full" />
          <Skeleton className="mt-2 h-8 w-48" />
          <Skeleton className="h-4 w-56" />
        </section>

        <div className="grid items-start gap-6 md:grid-cols-2">
          {[2, 5].map((rows, card) => (
            <Card
              key={card}
              size="sm"
              className="gap-0 pb-0"
            >
              <CardHeader className="border-b">
                <Skeleton className="h-5 w-32" />
              </CardHeader>
              <div className="divide-y">
                {Array.from({ length: rows }, (_, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[minmax(0,9rem)_1fr] gap-4 px-(--card-spacing) py-3 sm:grid-cols-[minmax(0,11rem)_1fr]"
                  >
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-36" />
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </main>
    </>
  );
}

// Read-only for now (D-45): the page shows the profile but has no editing
const AccountPage = ({ session }: { session: Session }) => {
  const getProfile = async (): Promise<Profile> => {
    const response = await fetch("/api/profile", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch profile");
    }

    return response.json();
  };

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["profile"],
    queryFn: getProfile,
  });

  if (isLoading) {
    return <AccountSkeleton />;
  }

  if (error) {
    return <p>Error loading profile</p>;
  }

  if (!profile) {
    return <p>Profile data could not be loaded.</p>;
  }

  const user = session.user;
  const isGuest = user.is_anonymous === true;
  // Google puts the profile photo in user_metadata; email sign-ups have none
  const avatarUrl: string | undefined = user.user_metadata?.avatar_url;
  const name = profile.name || "No name set";
  const email = isGuest ? "None (guest account)" : (profile.email ?? "None");

  return (
    <>
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 lg:p-6">
        <section className="relative isolate flex flex-col items-center gap-2 overflow-hidden py-10 text-center">
          {/* Decorative grid that fades out towards the edges */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]"
          />

          <Avatar className="size-24">
            <AvatarImage
              src={avatarUrl}
              alt={name}
            />
            <AvatarFallback>
              <UserIcon className="size-10" />
            </AvatarFallback>
          </Avatar>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <h1 className="text-2xl font-semibold">{name}</h1>
            <Badge variant={isGuest ? "outline" : "secondary"}>
              {isGuest ? "Guest" : PERM_LEVEL_LABELS[profile.perm_level]}
            </Badge>
          </div>

          {!isGuest && profile.email && (
            <p className="text-muted-foreground">{profile.email}</p>
          )}

          {isGuest && (
            <p className="max-w-md text-sm text-muted-foreground">
              Guest accounts are temporary. Once you sign out, you can't get
              back into this one.
            </p>
          )}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <DetailsCard title="Personal details">
            <DetailRow label="Name">{name}</DetailRow>
            <DetailRow label="Email">{email}</DetailRow>
          </DetailsCard>

          <DetailsCard title="Account details">
            <DetailRow label="Permission level">
              <Badge variant="secondary">
                {PERM_LEVEL_LABELS[profile.perm_level]}
              </Badge>
              <p className="mt-1 text-xs text-muted-foreground">
                Only an admin can change this.
              </p>
            </DetailRow>
            <DetailRow label="Sign-in method">
              {signInMethodLabel(user)}
            </DetailRow>
            {!isGuest && (
              <DetailRow label="Email verified">
                {user.email_confirmed_at ? (
                  <Badge variant="secondary">
                    <BadgeCheckIcon />
                    Verified
                  </Badge>
                ) : (
                  <Badge variant="outline">Not verified</Badge>
                )}
              </DetailRow>
            )}
            <DetailRow label="Account created">
              {formatDateTime(profile.created_at)}
            </DetailRow>
            <DetailRow label="Signed in">
              {user.last_sign_in_at
                ? formatDateTime(user.last_sign_in_at)
                : "Unknown"}
            </DetailRow>
          </DetailsCard>
        </div>
      </main>
    </>
  );
};

export default AccountPage;
