import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, comments, priorities, ticketStatuses, tickets, users } from "@/db/schema";
import { crewAuthorized, crewOrg, notFound } from "@/lib/crew-api";

// One ticket with its latest comments, so a bot can understand and draft a reply.
export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!crewAuthorized(request)) return notFound();
  const org = await crewOrg();
  if (!org) return NextResponse.json({ error: "Set CREW_ORG_SLUG" }, { status: 500 });
  const { key } = await params;
  const [t] = await db
    .select({ t: tickets, status: ticketStatuses.name, statusCategory: ticketStatuses.category, priority: priorities.name, client: clients.name, clientKey: clients.key, clientWebsite: clients.website })
    .from(tickets)
    .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
    .innerJoin(priorities, eq(priorities.id, tickets.priorityId))
    .leftJoin(clients, eq(clients.id, tickets.clientId))
    .where(and(eq(tickets.orgId, org.id), eq(tickets.key, key.toUpperCase()), isNull(tickets.deletedAt)));
  if (!t) return NextResponse.json({ error: "No such ticket" }, { status: 404 });
  const thread = await db
    .select({ body: comments.body, visibility: comments.visibility, at: comments.createdAt, author: users.name, authorEmail: users.email })
    .from(comments)
    .leftJoin(users, eq(users.id, comments.authorUserId))
    .where(and(eq(comments.ticketId, t.t.id), isNull(comments.deletedAt)))
    .orderBy(desc(comments.createdAt))
    .limit(20);
  return NextResponse.json(
    {
      key: t.t.key,
      title: t.t.title,
      description: t.t.description,
      source: t.t.source,
      status: t.status,
      statusCategory: t.statusCategory,
      priority: t.priority,
      clientVisible: t.t.isClientVisible,
      client: t.client && { key: t.clientKey, name: t.client, website: t.clientWebsite },
      formData: t.t.formData,
      createdAt: t.t.createdAt,
      comments: thread.reverse(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
