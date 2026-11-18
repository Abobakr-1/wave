import { Skeleton } from "@/components/ui/Surface";

/** Route-level loading state shown while a dashboard page queries MySQL. */
export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-2 pb-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-16" />
              </div>
              <Skeleton className="h-9 w-9 rounded-lg" />
            </div>
            <Skeleton className="mt-4 h-8 w-full" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="card p-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-[200px] w-full" />
        </div>
        <div className="card p-5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="mt-4 h-[200px] w-full" />
        </div>
      </div>

      <p className="sr-only">Loading dashboard data from the database.</p>
    </div>
  );
}