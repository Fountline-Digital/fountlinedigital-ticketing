import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { comments, tickets } from "@/db/schema";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { clientUserIds } from "@/lib/portal";
import { crewAuthor, crewAuthorized, crewOrg, notFound } from "@/lib/crew-api";

// Posts an approved crew reply on a ticket, under CREW_AUTHOR_EMAIL's name.
// visibility "client" = the client sees it and gets the usual reply email; "internal" = team only.
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!crewAuthorized(request)) return notFound();
  const org = await crewOrg();
  if (!org) return NextResponse.json({ error: "Set CREW_ORG_SLUG" }, { status: 500 });
  const author = await crewAuthor(org.id);
  if (!author) return NextResponse.json({ error: "Set CREW_AUTHOR_EMAIL to an active team member" }, { status: 500 });
  const { key } = await params;
  const input = (await request.json().catch(() => ({}))) as { body?: string; visibility?: string; approvedBy?: string };
  const text = (input.body ?? "").trim().slice(0, 10000);
  const visibility = input.visibility === "client" ? "client" : "internal";
  if (!text) return NextResponse.json({ error: "Empty comment" }, { status: 400 });

  const [t] = await db.select().from(tickets).where(and(eq(tickets.orgId, org.id), eq(tickets.key, key.toUpperCase()), isNull(tickets.deletedAt)));
  if (!t) return NextResponse.json({ error: "No such ticket" }, { status: 404 });
  if (visibility === "client" && !t.isClientVisible) {
    return NextResponse.json({ error: "Ticket is hidden from the client; post internal or make it client-visible" }, { status: 409 });
  }

  const [comment] = await db.insert(comments).values({ orgId: org.id, ticketId: t.id, authorUserId: author.id, body: text, visibility }).returning();
  if (visibility === "client" && !t.firstResponseAt && t.responseDueAt) {
    await db.update(tickets).set({ firstResponseAt: new Date() }).where(and(eq(tickets.id, t.id), isNull(tickets.firstResponseAt)));
  }
  if (visibility === "client") {
    await notify(db, {
      orgId: org.id,
      ticketId: t.id,
      url: `/portal/tickets/${t.key}`,
      userIds: await clientUserIds(t.clientId),
      eventKey: "portal.reply",
      title: `New reply on “${t.title}”`,
      body: text.slice(0, 300),
      exceptUserId: author.id,
    });
  }
  await audit({
    orgId: org.id,
    actorUserId: author.id,
    action: "ticket.comment",
    entityType: "ticket",
    entityId: t.id,
    entityKey: t.key,
    metadata: { commentId: comment.id, visibility, via: "crew", approvedBy: input.approvedBy ?? null },
  });
  return NextResponse.json({ ok: true, commentId: comment.id });
}
