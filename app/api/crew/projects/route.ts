import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, projects, serviceLines } from "@/db/schema";
import { crewAuthorized, crewOrg, notFound } from "@/lib/crew-api";

// Projects with client and service line (for Content case studies and crew status reports).
export async function GET(request: Request) {
  if (!crewAuthorized(request)) return notFound();
  const org = await crewOrg();
  if (!org) return NextResponse.json({ error: "Set CREW_ORG_SLUG" }, { status: 500 });
  const rows = await db
    .select({
      key: projects.key,
      name: projects.name,
      status: projects.status,
      completedAt: projects.completedAt,
      createdAt: projects.createdAt,
      client: clients.name,
      clientWebsite: clients.website,
      serviceLine: serviceLines.name,
    })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(serviceLines, eq(serviceLines.id, projects.serviceLineId))
    .where(and(eq(projects.orgId, org.id), isNull(projects.deletedAt)))
    .orderBy(desc(projects.createdAt))
    .limit(100);
  return NextResponse.json(rows, { headers: { "Cache-Control": "no-store" } });
}
