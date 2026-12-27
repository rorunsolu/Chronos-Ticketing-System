import type { User } from "@supabase/supabase-js";

// Password rules for email/password accounts (D-46). They match the Supabase
// Email provider settings: minimum length 6 and "Letters and digits".
// Supabase enforces them too; these are for showing the rules as you type.
export const MIN_PASSWORD_LENGTH = 6;

export type PasswordRule = {
  id: "length" | "letter" | "digit";
  label: string;
  met: boolean;
};

export function checkPasswordRules(password: string): PasswordRule[] {
  return [
    {
      id: "length",
      label: `At least ${MIN_PASSWORD_LENGTH} characters`,
      met: password.length >= MIN_PASSWORD_LENGTH,
    },
    {
      id: "letter",
      label: "At least one letter",
      met: /[a-zA-Z]/.test(password),
    },
    {
      id: "digit",
      label: "At least one digit",
      met: /[0-9]/.test(password),
    },
  ];
}

export function meetsPasswordRules(password: string): boolean {
  return checkPasswordRules(password).every((rule) => rule.met);
}

// Who can change their password on the Security page (D-46):
// - "password": has an email/password login, even if Google is linked too
// - "guest": anonymous sign-in, no password
// - "oauth": signs in only through a provider such as Google
export type PasswordAccess = "password" | "guest" | "oauth";

export function getPasswordAccess(
  user: Pick<User, "is_anonymous" | "app_metadata">,
): PasswordAccess {
  if (user.is_anonymous) return "guest";
  const providers: unknown = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes("email")) {
    return "password";
  }
  return "oauth";
}
