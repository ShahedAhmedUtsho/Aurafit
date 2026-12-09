import type { ActivitySegment } from "@aurafit/shared";
import { Badge } from "@/components/ui/badge";

export const SEGMENT_LABELS: Record<ActivitySegment, string> = {
  REGULAR: "Regular",
  ACTIVE: "Active",
  LAPSED: "Lapsed",
  NEVER: "Never trained",
};

/** What each segment means, in the words the dashboard uses. */
export const SEGMENT_HINTS: Record<ActivitySegment, string> = {
  REGULAR: "Trained in 3 or more of the last 4 weeks",
  ACTIVE: "Trained in the last 14 days, but not every week",
  LAPSED: "Trained before, but not in the last 14 days",
  NEVER: "Signed up, no finished workout yet",
};

export function SegmentBadge({ segment }: { segment: ActivitySegment }) {
  return (
    <Badge
      variant={segment === "REGULAR" ? "default" : segment === "ACTIVE" ? "secondary" : "outline"}
      title={SEGMENT_HINTS[segment]}
    >
      {SEGMENT_LABELS[segment]}
    </Badge>
  );
}
