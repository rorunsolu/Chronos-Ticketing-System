import type { User } from "@supabase/supabase-js";

// The profile photo isn't stored in public.users; it comes from the sign-in
// provider. Supabase copies it into user_metadata on sign-in (Google sets both
// avatar_url and picture). If the account was linked to a provider later, the
// photo may only be on that linked identity, so check those too.
// Returns undefined for email-only and guest accounts.
export function getAvatarUrl(
  user: Pick<User, "user_metadata" | "identities"> | null | undefined,
): string | undefined {
  if (!user) return undefined;

  const fromMetadata = pickPhoto(user.user_metadata);
  if (fromMetadata) return fromMetadata;

  for (const identity of user.identities ?? []) {
    const fromIdentity = pickPhoto(identity.identity_data);
    if (fromIdentity) return fromIdentity;
  }
  return undefined;
}

function pickPhoto(data: Record<string, unknown> | undefined): string | undefined {
  const url = data?.avatar_url ?? data?.picture;
  return typeof url === "string" && url !== "" ? url : undefined;
}
