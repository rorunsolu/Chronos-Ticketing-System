import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Placeholder for TicketTable while tickets load: a toolbar row, a header
// row and a few body rows, in the same Card the real table sits in, so the
// page doesn't jump when the data arrives.
export default function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card
      className="gap-0 p-0"
      aria-busy="true"
      aria-label="Loading tickets"
    >
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="flex gap-4 border-b px-3 py-3">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-4 w-1/6" />
        <Skeleton className="h-4 w-1/6" />
        <Skeleton className="h-4 w-1/6" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="flex gap-4 border-b px-3 py-4 last:border-b-0"
        >
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-1/6" />
          <Skeleton className="h-4 w-1/6" />
          <Skeleton className="h-4 w-1/6" />
        </div>
      ))}
    </Card>
  );
}
