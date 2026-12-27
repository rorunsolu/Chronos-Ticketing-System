import { useState, type ComponentProps, type FormEvent } from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import {
  CheckIcon,
  CircleIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
} from "lucide-react";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  checkPasswordRules,
  getPasswordAccess,
  meetsPasswordRules,
} from "@/common/password";
import { useAuth } from "@/context/AuthContext";

// Off for now: sessions older than 24 hours need an emailed code (D-46), and
// Supabase's built-in mailer only sends to the project's team. Set to true once
// custom SMTP is set up in Supabase. Typed as boolean so TypeScript doesn't
// treat the enabled branches as unreachable.
const PASSWORD_CHANGE_ENABLED: boolean = false;

// Turns a Supabase Auth error into a message for the form
function passwordErrorMessage(error: AuthError): string {
  switch (error.code) {
    // Supabase's "Require current password" is on (D-46). Supabase sends this
    // code for a wrong current password (checked 2026-12-21); the supabase-js
    // ErrorCode type doesn't list it.
    case "current_password_invalid":
      return "Your current password is wrong.";
    case "same_password":
      return "Your new password must be different from your current one.";
    case "weak_password":
      return "That password doesn't meet the requirements.";
    case "reauthentication_not_valid":
      return "That code is wrong or has expired. Send a new one and try again.";
    case "over_email_send_rate_limit":
      return "Too many codes sent. Wait a minute, then try again.";
    default:
      return error.message || "Couldn't change your password. Try again.";
  }
}

// A password field with a show/hide button, matching the sign-in form's
function PasswordInput({
  id,
  ...props
}: Omit<ComponentProps<typeof Input>, "type" | "className">) {
  const [isVisible, setIsVisible] = useState(false);
  const ToggleIcon = isVisible ? EyeOffIcon : EyeIcon;

  return (
    <div className="relative">
      <Input
        {...props}
        id={id}
        type={isVisible ? "text" : "password"}
        className="pe-9"
      />
      <button
        type="button"
        aria-controls={id}
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        disabled={props.disabled}
        className="absolute inset-y-0 end-0 flex h-full w-9 items-center justify-center rounded-e-md text-muted-foreground/80 outline-none transition-[color,box-shadow] hover:text-foreground focus:z-10 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
        onClick={() => setIsVisible((prev) => !prev)}
      >
        <ToggleIcon
          aria-hidden
          className="size-4"
        />
      </button>
    </div>
  );
}

function PasswordRules({ password }: { password: string }) {
  return (
    <ul
      className="flex flex-col gap-1 text-sm"
      aria-label="Password requirements"
    >
      {checkPasswordRules(password).map((rule) => (
        <li
          key={rule.id}
          className={
            rule.met
              ? "flex items-center gap-2 text-foreground"
              : "flex items-center gap-2 text-muted-foreground"
          }
        >
          {rule.met ? (
            <CheckIcon
              aria-hidden
              className="size-4 text-green-600 dark:text-green-500"
            />
          ) : (
            <CircleIcon
              aria-hidden
              className="size-4"
            />
          )}
          {rule.label}
          <span className="sr-only">{rule.met ? "(met)" : "(not met)"}</span>
        </li>
      ))}
    </ul>
  );
}

// "form": entering the new password
// "code": Supabase wants a reauthentication code, sent by email (D-46)
type Step = "form" | "code";

function ChangePasswordForm() {
  const { updatePassword, sendReauthenticationCode } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>("form");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const passwordsMatch = password === confirm;
  const canSubmit =
    PASSWORD_CHANGE_ENABLED &&
    currentPassword !== "" &&
    meetsPasswordRules(password) &&
    passwordsMatch &&
    !isSubmitting;

  const reset = () => {
    setCurrentPassword("");
    setPassword("");
    setConfirm("");
    setCode("");
    setStep("form");
  };

  // Supabase's "Secure password change" is on: if the session is older than
  // 24 hours, updateUser fails with reauthentication_needed. Then we ask
  // Supabase to email a code and send it back as the nonce.
  const handleSubmitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsSubmitting(true);
    setError(null);
    setSuccess(false);

    const { error } = await updatePassword(password, currentPassword);

    if (!error) {
      reset();
      setSuccess(true);
    } else if (error.code === "reauthentication_needed") {
      const { error: reauthError } = await sendReauthenticationCode();
      if (reauthError) {
        setError(passwordErrorMessage(reauthError));
      } else {
        setStep("code");
      }
    } else {
      setError(passwordErrorMessage(error));
    }
    setIsSubmitting(false);
  };

  const handleSubmitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (code.trim() === "" || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    const { error } = await updatePassword(
      password,
      currentPassword,
      code.trim(),
    );

    if (error) {
      setError(passwordErrorMessage(error));
    } else {
      reset();
      setSuccess(true);
    }
    setIsSubmitting(false);
  };

  const handleResendCode = async () => {
    setIsSubmitting(true);
    setError(null);
    const { error } = await sendReauthenticationCode();
    if (error) setError(passwordErrorMessage(error));
    setIsSubmitting(false);
  };

  if (step === "code") {
    return (
      <form
        onSubmit={handleSubmitCode}
        noValidate
      >
        <FieldGroup>
          <p className="text-sm text-muted-foreground">
            You signed in more than 24 hours ago, so we need to check it's you.
            We've emailed you a 6-digit code. It expires after a few minutes.
          </p>
          <Field>
            <FieldLabel htmlFor="reauth-code">Verification code</FieldLabel>
            <Input
              id="reauth-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={code.trim() === "" || isSubmitting}
            >
              {isSubmitting && <Spinner />}
              Change password
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleResendCode}
            >
              Send a new code
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => {
                setStep("form");
                setCode("");
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </FieldGroup>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmitPassword}
      noValidate
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="current-password">Current password</FieldLabel>
          <PasswordInput
            id="current-password"
            disabled={!PASSWORD_CHANGE_ENABLED}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setSuccess(false);
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="new-password">New password</FieldLabel>
          <PasswordInput
            id="new-password"
            disabled={!PASSWORD_CHANGE_ENABLED}
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setSuccess(false);
            }}
          />
          <PasswordRules password={password} />
        </Field>
        <Field>
          <FieldLabel htmlFor="confirm-password">
            Confirm new password
          </FieldLabel>
          <PasswordInput
            id="confirm-password"
            disabled={!PASSWORD_CHANGE_ENABLED}
            autoComplete="new-password"
            aria-invalid={confirm !== "" && !passwordsMatch}
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setSuccess(false);
            }}
          />
          {confirm !== "" && !passwordsMatch && (
            <FieldError>The passwords don't match.</FieldError>
          )}
        </Field>
        {!PASSWORD_CHANGE_ENABLED && (
          <p className="flex gap-2 text-sm text-muted-foreground">
            <InfoIcon
              aria-hidden
              className="mt-0.5 size-4 shrink-0"
            />
            Changing your password is temporarily disabled because of an issue
            with our verification emails. This will be fixed in a future update.
          </p>
        )}
        {error && <FieldError>{error}</FieldError>}
        {success && (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-green-600 dark:text-green-500"
          >
            <CheckIcon
              aria-hidden
              className="size-4"
            />
            Your password has been changed.
          </p>
        )}
        <div>
          <Button
            type="submit"
            disabled={!canSubmit}
          >
            {isSubmitting && <Spinner />}
            Change password
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

// Shown instead of the form to accounts without a password (D-46)
function NoPasswordNotice({ reason }: { reason: "guest" | "oauth" }) {
  return (
    <div className="flex gap-3 rounded-lg border bg-muted/50 p-4 text-sm">
      <InfoIcon
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="flex flex-col gap-1">
        <p className="font-medium">You can't change a password here</p>
        <p className="text-muted-foreground">
          {reason === "guest"
            ? "Guest accounts don't have a password."
            : "You sign in with Google, so there's no password to change here. Manage your Google account's security with Google."}
        </p>
      </div>
    </div>
  );
}

const SecurityPage = ({ session }: { session: Session }) => {
  const access = getPasswordAccess(session.user);

  return (
    <>
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 lg:p-6">
        <div>
          <h1 className="text-2xl font-semibold">Security</h1>
          <p className="text-muted-foreground">
            Manage how you sign in to Chronos Desk.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>
              Choose a new password for signing in with your email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {access === "password" ? (
              <ChangePasswordForm />
            ) : (
              <NoPasswordNotice reason={access} />
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
};

export default SecurityPage;
