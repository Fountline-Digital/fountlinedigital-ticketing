import "server-only";
import { timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations, users } from "@/db/schema";

// Private API for the Fountline AI crew (Discord bots on the home server).
// Every request needs: Authorization: Bearer $CREW_API_SECRET (32+ characters).

export function crewAuthorized(request: Request) {
  const secret = process.env.CREW_API_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || secret.length < 32) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The org the crew works for: CREW_ORG_SLUG, or the only org if there is just one. */
export async function crewOrg() {
  const slug = process.env.CREW_ORG_SLUG;
  if (slug) {
    const [org] = await db.select().from(organizations).where(eq(organizations.slug, slug));
    return org ?? null;
  }
  const orgs = await db.select().from(organizations).limit(2);
  return orgs.length === 1 ? orgs[0] : null;
}

/** Whose name approved crew replies go out under (CREW_AUTHOR_EMAIL, an active team member). */
export async function crewAuthor(orgId: string) {
  const email = process.env.CREW_AUTHOR_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.orgId, orgId), eq(memberships.status, "active")))
    .where(eq(users.email, email));
  return row ?? null;
}

export const notFound = () => new Response("Not found", { status: 404 });
