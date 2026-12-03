import { NextResponse } from "next/server";
import { getDashboardData, requireApiUser } from "@/lib/queries";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const data = getDashboardData(auth.db, auth.user);
  return NextResponse.json(data);
}
