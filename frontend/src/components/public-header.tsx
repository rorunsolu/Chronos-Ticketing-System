import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/themeToggle";

// Top bar for signed-out pages (/landing, /signin, /signup): logo on the
// left, an auth link and the theme toggle on the right. Signed-in pages use
// SiteHeader instead.
export function PublicHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // On the sign-in page, offer the other route instead of linking to itself
  const authLink =
    pathname === "/signin"
      ? { to: "/signup", label: "Sign up" }
      : { to: "/signin", label: "Sign in" };

  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
      <Link
        to="/landing"
        className="flex items-center gap-2 font-semibold"
      >
        <img
          src="/chronos-logo.svg"
          alt=""
          className="size-6"
        />
        Chronos Desk
      </Link>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          onClick={() => navigate(authLink.to)}
        >
          {authLink.label}
        </Button>
        <ModeToggle />
      </div>
    </header>
  );
}
