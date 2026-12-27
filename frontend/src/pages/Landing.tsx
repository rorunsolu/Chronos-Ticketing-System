import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  HistoryIcon,
  TicketIcon,
  TimerIcon,
  UserCheckIcon,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { PublicHeader } from "@/components/public-header";
import { useResolvedTheme } from "@/components/theme-provider";
import { useAuth } from "@/context/AuthContext";
import LandingDashHeroDesktopDark from "@/assets/LandingDashHeroDesktopDark.png";
import LandingDashHeroDesktopLight from "@/assets/LandingDashHeroDesktopLight.png";
import LandingDashHeroMobileDark from "@/assets/LandingDashHeroMobileDark.png";
import LandingDashHeroMobileLight from "@/assets/LandingDashHeroMobileLight.png";
import LandingFeatureAssignDark from "@/assets/LandingFeatureAssignDark.png";
import LandingFeatureAssignLight from "@/assets/LandingFeatureAssignLight.png";
import LandingFeatureHistoryDark from "@/assets/LandingFeatureHistoryDark.png";
import LandingFeatureHistoryLight from "@/assets/LandingFeatureHistoryLight.png";
import LandingFeatureSlaDark from "@/assets/LandingFeatureSlaDark.png";
import LandingFeatureSlaLight from "@/assets/LandingFeatureSlaLight.png";
import LandingFeatureTicketsDark from "@/assets/LandingFeatureTicketsDark.png";
import LandingFeatureTicketsLight from "@/assets/LandingFeatureTicketsLight.png";

// Public welcome page for signed-out visitors. App.tsx sends signed-in users
// to / (the dashboard) instead, so this page never needs to check the session.

// One screenshot per theme; the page shows the one matching the current theme
type ThemedImage = { light: string; dark: string };

const heroDesktop: ThemedImage = {
  light: LandingDashHeroDesktopLight,
  dark: LandingDashHeroDesktopDark,
};

const heroMobile: ThemedImage = {
  light: LandingDashHeroMobileLight,
  dark: LandingDashHeroMobileDark,
};

type Feature = {
  icon: LucideIcon;
  title: string;
  description: string;
  // Bento layout on md+ screens: "wide" spans 2 of the 3 columns
  span: "wide" | "narrow";
  // Screenshot imports (e.g. from "@/assets/..."). Leave unset to show the
  // placeholder until real screenshots exist.
  image?: ThemedImage;
};

const features: Feature[] = [
  {
    span: "wide",
    icon: TicketIcon,
    title: "Raise and track tickets",
    description:
      "Log a request in seconds, then follow it from open to resolved.",
    image: { light: LandingFeatureTicketsLight, dark: LandingFeatureTicketsDark },
  },
  {
    span: "narrow",
    icon: UserCheckIcon,
    title: "Assign to agents",
    description:
      "Agents pick up tickets or hand them to a teammate, so every request has an owner.",
    image: { light: LandingFeatureAssignLight, dark: LandingFeatureAssignDark },
  },
  {
    span: "narrow",
    icon: TimerIcon,
    title: "Stay ahead of SLAs",
    description:
      "Live countdowns and a health bar show what's overdue, what's due soon and what's on schedule.",
    image: { light: LandingFeatureSlaLight, dark: LandingFeatureSlaDark },
  },
  {
    span: "wide",
    icon: HistoryIcon,
    title: "Full change history",
    description:
      "Every status change, assignment and comment is recorded, so you can see exactly what happened and when.",
    image: { light: LandingFeatureHistoryLight, dark: LandingFeatureHistoryDark },
  },
];

const Landing = () => {
  const navigate = useNavigate();
  const { signInAsGuest } = useAuth();
  const theme = useResolvedTheme();
  const [guestPending, setGuestPending] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);

  // D-41. No navigate on success: the new session makes App.tsx redirect
  // /landing to / (the dashboard).
  const continueAsGuest = async () => {
    setGuestError(null);
    setGuestPending(true);
    const result = await signInAsGuest();
    if (!result.sucesses) {
      setGuestError(
        "Couldn't start a guest session. Please try again, or sign in.",
      );
      setGuestPending(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <PublicHeader />

      <main className="mx-auto max-w-5xl space-y-16 px-6 py-12 md:py-20">
        <section className="mx-auto max-w-2xl space-y-6 text-center">
          <h1 className="text-balance text-4xl font-semibold tracking-tight md:text-5xl">
            Support tickets, handled on time
          </h1>
          <p className="text-pretty text-lg text-muted-foreground">
            A modern help desk for raising, assigning and resolving support
            requests faster with real-time SLA tracking that keeps every ticket
            on course.
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              size="lg"
              className="px-5"
              disabled={guestPending}
              onClick={continueAsGuest}
            >
              {guestPending ? "Signing in…" : "Continue as guest"}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="px-5"
              onClick={() => navigate("/signin")}
            >
              Sign in
            </Button>
          </div>
          {guestError && (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {guestError}
            </p>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border shadow-2xl">
          {/* 40rem matches Tailwind's sm breakpoint */}
          <picture>
            <source
              media="(min-width: 40rem)"
              srcSet={heroDesktop[theme]}
            />
            <img
              src={heroMobile[theme]}
              alt="The Chronos Help Desk dashboard: an SLA health bar with overdue, due soon and on schedule counts above a table of tickets"
              className="block w-full"
            />
          </picture>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {features.map(({ icon: Icon, title, description, span, image }) => (
            <Card
              key={title}
              className={cn("gap-4", span === "wide" && "md:col-span-2")}
            >
              <CardContent className="flex-1">
                {image ? (
                  <img
                    src={image[theme]}
                    alt=""
                    className="h-full min-h-48 w-full rounded-lg object-cover object-top-left ring-1 ring-foreground/10"
                  />
                ) : (
                  // Placeholder until there's a screenshot for this feature
                  <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 rounded-lg bg-muted/40 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px] text-muted-foreground ring-1 ring-foreground/10">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-background ring-1 ring-foreground/10">
                      <Icon className="size-5 text-foreground" />
                    </div>
                    <span className="text-xs">Screenshot coming soon</span>
                  </div>
                )}
              </CardContent>
              <CardHeader>
                <CardTitle className="text-lg">{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
              <CardFooter>
                {/* Cosmetic for now: no click handler */}
                <Button
                  variant="link"
                  className="h-auto px-0 text-foreground"
                >
                  Learn more
                  <ArrowUpRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
};

export default Landing;
