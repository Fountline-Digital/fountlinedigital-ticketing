"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { savePreferences, type Prefs } from "./actions";

type Event = { key: string; label: string; description: string };

export function PreferencesForm({
  events,
  initial,
  readOnly = false,
  emailOff = false,
  emailLocked = [],
}: {
  events: Event[];
  initial: Prefs;
  readOnly?: boolean;
  emailOff?: boolean; // the admin turned off all notification emails
  emailLocked?: string[]; // events the admin turned off for email
}) {
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(prefs) !== JSON.stringify(initial);
  const locked = (key: string) => emailOff || emailLocked.includes(key);
  const allEmail = (value: boolean) => setPrefs((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, email: locked(k) ? v.email : value }])));
  const set = (key: string, field: "inApp" | "email", value: boolean) => setPrefs((p) => ({ ...p, [key]: { ...p[key], [field]: value } }));

  return (
    <Card>
      <CardContent className="space-y-4">
        {emailOff ? (
          <p className="rounded-lg border px-3 py-2 text-sm text-muted-foreground">Notification emails are turned off for everyone right now, so only the bell is used.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Quick switch for every email below:</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={readOnly} onClick={() => allEmail(true)}>
                All email on
              </Button>
              <Button size="sm" variant="outline" disabled={readOnly} onClick={() => allEmail(false)}>
                All email off
              </Button>
            </div>
          </div>
        )}
        <div className="grid grid-cols-[1fr_4rem_4rem] items-center gap-2 border-b pb-2 text-xs font-medium text-muted-foreground">
          <span>Event</span>
          <span className="text-center">In app</span>
          <span className="text-center">Email</span>
        </div>
        {events.map((e) => (
          <div key={e.key} className="grid grid-cols-[1fr_4rem_4rem] items-center gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">{e.label}</p>
              <p className="text-xs text-muted-foreground">{e.description}</p>
              {!emailOff && emailLocked.includes(e.key) && <p className="text-xs text-muted-foreground">Email turned off by an admin.</p>}
            </div>
            <div className="flex justify-center">
              <Checkbox disabled={readOnly} aria-label={`${e.label} in app`} checked={prefs[e.key]?.inApp} onCheckedChange={(c) => set(e.key, "inApp", Boolean(c))} />
            </div>
            <div className="flex justify-center">
              <Checkbox
                disabled={readOnly || locked(e.key)}
                title={locked(e.key) ? "Email is turned off for this by an admin" : undefined}
                aria-label={`${e.label} by email`}
                checked={locked(e.key) ? false : prefs[e.key]?.email}
                onCheckedChange={(c) => set(e.key, "email", Boolean(c))}
              />
            </div>
          </div>
        ))}
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button variant="ghost" disabled={!dirty || pending} onClick={() => setPrefs(initial)}>
            Reset
          </Button>
          <Button
            disabled={readOnly || !dirty || pending}
            onClick={() =>
              start(async () => {
                const r = await savePreferences(prefs);
                if (r.error) toast.error(r.error);
                else toast.success(r.ok);
              })
            }
          >
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
