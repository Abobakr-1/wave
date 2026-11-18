import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Badge, EmptyState } from "@/components/ui/Surface";
import { activityTone, formatDateTime, formatDuration } from "@/lib/format";
import type { RecentEvent } from "@/lib/queries/metrics";

/** Recent activity rows. Employee links respect the caller's permissions. */
export function EventList({
  events,
  canSeeIdentity,
  emptyTitle = "No activity recorded yet",
  emptyDescription,
  showEmployeeLink = true,
}: {
  events: RecentEvent[];
  canSeeIdentity: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  showEmployeeLink?: boolean;
}) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon="activity"
        title={emptyTitle}
        description={
          emptyDescription ??
          "Activity events appear here as soon as the camera and sensors record a state change."
        }
        compact
      />
    );
  }

  return (
    <ul className="divide-y divide-line">
      {events.map((event) => {
        const tone = activityTone(event.activity);
        const open = event.endTime === null;
        return (
          <li key={event.eventId} className="group flex items-start gap-3 px-5 py-3">
            <span className="relative mt-1.5 flex h-2 w-2 shrink-0 items-center justify-center">
              <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {canSeeIdentity ? (
                  showEmployeeLink ? (
                    <Link
                      href={`/dashboard/employees/${event.employeeId}`}
                      className="truncate text-[12.5px] font-semibold text-navy-900 hover:text-cyan-700 hover:underline"
                    >
                      {event.employee}
                    </Link>
                  ) : (
                    <span className="truncate text-[12.5px] font-semibold text-navy-900">
                      {event.employee}
                    </span>
                  )
                ) : (
                  <span className="truncate text-[12.5px] font-medium text-ink-500">
                    Employee #{event.employeeId}
                  </span>
                )}

                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}
                >
                  {event.activity}
                </span>

                {open && (
                  <Badge tone="info" className="!text-[10px]">
                    in progress
                  </Badge>
                )}
              </div>

              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-500">
                <span className="inline-flex items-center gap-1">
                  <Icon name="clock" size={10} />
                  {formatDateTime(event.startTime)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Icon name="camera" size={10} />
                  {event.camera}
                </span>
                {event.department && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{event.department}</span>
                  </>
                )}
              </p>
            </div>

            <span className="stat-value shrink-0 pt-1 text-[11.5px] tabular-nums text-ink-500">
              {open ? "—" : formatDuration(event.durationSeconds)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}