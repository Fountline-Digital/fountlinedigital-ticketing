import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clientContacts, clients } from "@/db/schema";
import { crewAuthorized, crewOrg, notFound } from "@/lib/crew-api";

// Active clients with their website and primary contact (for site monitoring and support).
export async function GET(request: Request) {
  if (!crewAuthorized(request)) return notFound();
  const org = await crewOrg();
  if (!org) return NextResponse.json({ error: "Set CREW_ORG_SLUG" }, { status: 500 });
  const rows = await db
    .select({ id: clients.id, key: clients.key, name: clients.name, website: clients.website, status: clients.status })
    .from(clients)
    .where(and(eq(clients.orgId, org.id), isNull(clients.deletedAt)));
  const contacts = await db
    .select({ clientId: clientContacts.clientId, name: clientContacts.name, email: clientContacts.email, isPrimary: clientContacts.isPrimary })
    .from(clientContacts)
    .where(and(eq(clientContacts.orgId, org.id), isNull(clientContacts.deletedAt)));
  return NextResponse.json(
    rows.map((c) => {
      const mine = contacts.filter((x) => x.clientId === c.id);
      const primary = mine.find((x) => x.isPrimary) ?? mine[0] ?? null;
      return { key: c.key, name: c.name, website: c.website, status: c.status, primaryContact: primary && { name: primary.name, email: primary.email } };
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
