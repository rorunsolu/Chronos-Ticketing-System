import { Link } from "react-router-dom";
import { PublicHeader } from "@/components/public-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";

// Shown for any URL that matches no route in App.tsx
const NotFound = () => {
  const { session } = useAuth();

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Its Sign in link only makes sense when signed out */}
      {!session && <PublicHeader />}
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="text-muted-foreground">
          This page doesn't exist, or the link is wrong.
        </p>
        <Button
          nativeButton={false}
          render={<Link to={session ? "/" : "/landing"} />}
        >
          {session ? "Go to dashboard" : "Go to home page"}
        </Button>
      </main>
    </div>
  );
};

export default NotFound;
