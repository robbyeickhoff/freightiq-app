type Contribution = {
  id: string;
  user_id: string;
  username?: string | null;
  updated_at: string;
};

export function stopReportTargets(
  stopId: string,
  ownerId: string | null,
  viewerId: string | null,
  reports: readonly Contribution[],
) {
  const targets = [];
  if (ownerId && ownerId !== viewerId) {
    targets.push({
      subjectType: "stop" as const,
      subjectId: stopId,
      ownerId,
    });
  }
  for (const report of reports) {
    if (report.user_id === viewerId) continue;
    targets.push({
      subjectType: "report" as const,
      subjectId: report.id,
      ownerId: report.user_id,
      ownerName: report.username || "Driver",
      updatedAt: report.updated_at,
    });
  }
  return targets;
}
