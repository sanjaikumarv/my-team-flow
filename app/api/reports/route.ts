import { NextResponse } from "next/server";
import { getReportsData, requireApiUser } from "@/lib/queries";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const teamId = searchParams.get("teamId") || undefined;
  const projectId = searchParams.get("projectId") || undefined;
  const startDate = searchParams.get("startDate") || undefined;
  const endDate = searchParams.get("endDate") || undefined;

  const reports = getReportsData(auth.db, auth.user, {
    teamId,
    projectId,
    startDate,
    endDate,
  });

  return NextResponse.json(reports);
}
