import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleX,
  Clock,
  FileText,
  Plus,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { ModeToggle } from "@/components/themeToggle";
import NewTicketDialog from "@/components/NewTicketDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------

type TicketStatus = "pending" | "resolved" | "closed";

type MockTicket = {
  id: number;
  createdAt: Date;
  status: TicketStatus;
};

type TimeRange = "24h" | "7d" | "30d";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const RANGE_CONFIG: Record<
  TimeRange,
  { label: string; durationMs: number; bucketMs: number }
> = {
  "24h": { label: "Last 24 hours", durationMs: DAY, bucketMs: 2 * HOUR },
  "7d": { label: "Last 7 days", durationMs: 7 * DAY, bucketMs: DAY },
  "30d": { label: "Last 30 days", durationMs: 30 * DAY, bucketMs: DAY },
};

// Small seeded PRNG so the mock data is stable between renders/reloads.
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 60 days of tickets so every range also has a previous period to compare to.
function generateMockTickets(now: number): MockTicket[] {
  const rand = mulberry32(42);
  const tickets: MockTicket[] = [];
  const count = 420;

  for (let i = 0; i < count; i++) {
    const ageMs = rand() * 60 * DAY;
    const createdAt = new Date(now - ageMs);
    // Newer tickets are more likely to still be pending.
    const pendingChance = ageMs < 3 * DAY ? 0.7 : 0.2;
    const roll = rand();
    const status: TicketStatus =
      roll < pendingChance
        ? "pending"
        : roll < pendingChance + (1 - pendingChance) * 0.65
          ? "resolved"
          : "closed";
    tickets.push({ id: i + 1, createdAt, status });
  }

  return tickets;
}

function formatBucketLabel(date: Date, range: TimeRange) {
  if (range === "24h") {
    return date.toLocaleTimeString("en-US", { hour: "numeric" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ---------------------------------------------------------------------------
// Chart config
// ---------------------------------------------------------------------------

const chartConfig = {
  tickets: {
    label: "Tickets",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------

type StatCardProps = {
  title: string;
  value: number;
  icon: LucideIcon;
  footer: string;
  tone?: "default" | "positive" | "negative";
};

function StatCard({
  title,
  value,
  icon: Icon,
  footer,
  tone = "default",
}: StatCardProps) {
  const toneClass =
    tone === "positive"
      ? "text-emerald-500"
      : tone === "negative"
        ? "text-red-500"
        : "text-muted-foreground";

  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardAction>
          <Icon className="size-5 text-muted-foreground" />
        </CardAction>
        <CardTitle className="text-4xl font-semibold tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardFooter className={`flex items-center gap-1 text-sm ${toneClass}`}>
        {tone === "positive" && <ArrowUp className="size-4" />}
        {tone === "negative" && <ArrowDown className="size-4" />}
        {footer}
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const Dashboard = () => {
  const { session } = useAuth();
  const [timeRange, setTimeRange] = useState<TimeRange>("7d");

  const [now] = useState(() => Date.now());
  const tickets = useMemo(() => generateMockTickets(now), [now]);

  const displayName =
    session?.user?.user_metadata?.first_name ??
    session?.user?.email?.split("@")[0] ??
    "there";

  const { label: rangeLabel, durationMs, bucketMs } = RANGE_CONFIG[timeRange];

  const { stats, chartData, trend } = useMemo(() => {
    const start = now - durationMs;
    const prevStart = start - durationMs;

    const inRange = tickets.filter((t) => t.createdAt.getTime() >= start);
    const prevCount = tickets.filter((t) => {
      const ts = t.createdAt.getTime();
      return ts >= prevStart && ts < start;
    }).length;

    const bucketCount = Math.ceil(durationMs / bucketMs);
    const buckets = Array.from({ length: bucketCount }, (_, i) => ({
      label: formatBucketLabel(new Date(start + i * bucketMs), timeRange),
      tickets: 0,
    }));
    for (const t of inRange) {
      const idx = Math.min(
        bucketCount - 1,
        Math.floor((t.createdAt.getTime() - start) / bucketMs),
      );
      buckets[idx].tickets++;
    }

    const trendPct =
      prevCount === 0
        ? 0
        : Math.round(((inRange.length - prevCount) / prevCount) * 100);

    return {
      stats: {
        total: inRange.length,
        pending: inRange.filter((t) => t.status === "pending").length,
        resolved: inRange.filter((t) => t.status === "resolved").length,
        closed: inRange.filter((t) => t.status === "closed").length,
      },
      chartData: buckets,
      trend: trendPct,
    };
  }, [tickets, now, durationMs, bucketMs, timeRange]);

  return (
    <>
      <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b">
        <div className="flex w-full items-center gap-2 px-4 lg:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mx-2 h-4 data-vertical:self-auto"
          />
          <div className="ml-auto">
            <ModeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        {/* Greeting */}
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome back, {displayName}
          </h1>
          <p className="text-muted-foreground">
            Track and manage your ticket activity
          </p>
        </div>

        {/* Filters + action */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ToggleGroup
            variant="outline"
            spacing={0}
            multiple={false}
            value={[timeRange]}
            onValueChange={(value) => {
              if (value.length > 0) setTimeRange(value[0] as TimeRange);
            }}
          >
            {(Object.keys(RANGE_CONFIG) as TimeRange[]).map((key) => (
              <ToggleGroupItem
                key={key}
                value={key}
                className="px-4"
              >
                {RANGE_CONFIG[key].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <NewTicketDialog
            trigger={
              <Button className="bg-emerald-500 text-black hover:bg-emerald-400">
                <Plus />
                New Ticket
              </Button>
            }
          />
        </div>

        {/* Stat cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Tickets"
            value={stats.total}
            icon={FileText}
            footer={rangeLabel}
          />
          <StatCard
            title="Pending Tickets"
            value={stats.pending}
            icon={Clock}
            footer="Needs attention"
            tone={stats.pending > 0 ? "negative" : "default"}
          />
          <StatCard
            title="Resolved"
            value={stats.resolved}
            icon={CircleCheck}
            footer={rangeLabel}
            tone="positive"
          />
          <StatCard
            title="Closed"
            value={stats.closed}
            icon={CircleX}
            footer={rangeLabel}
          />
        </section>

        {/* Ticket volume */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-xl">
              Ticket Volume
              <Badge
                variant="outline"
                className={
                  trend >= 0
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                    : "border-red-500/30 bg-red-500/10 text-red-500"
                }
              >
                {trend >= 0 ? <TrendingUp /> : <TrendingDown />}
                {trend >= 0 ? "+" : ""}
                {trend}%
              </Badge>
            </CardTitle>
            <CardDescription>{rangeLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={chartConfig}
              className="aspect-auto h-[300px] w-full"
            >
              <BarChart
                accessibilityLayer
                data={chartData}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={16}
                />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent />}
                />
                <Bar
                  dataKey="tickets"
                  fill="var(--color-tickets)"
                  radius={4}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </main>
    </>
  );
};

export default Dashboard;
