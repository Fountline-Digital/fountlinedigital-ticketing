"use client";
import { useState, useTransition } from "react";
import { Mail, MoreHorizontal, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addWebhook,
  deleteWebhook,
  retryFailedEmails,
  saveEmailRules,
  saveEmailSettings,
  sendTestEmail,
  testWebhook,
  updateWebhook,
  type Result,
} from "./actions";

type EventOpt = { value: string; label: string; hint: string };
type Hook = { id: string; name: string; events: string[]; isActive: boolean; teamRoleIds: string[] };
type Team = { value: string; label: string };

function useRun() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      const r = await fn();
      if (r.error) toast.error(r.error);
      else if (r.ok) toast.success(r.ok);
      after?.(r);
    });
  return { pending, run };
}

export function EmailCard({ senderName, replyTo, stats }: { senderName: string; replyTo: string; stats: { sent: number; pending: number; failed: number } }) {
  const { pending, run } = useRun();
  const [name, setName] = useState(senderName);
  const [reply, setReply] = useState(replyTo);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="size-4" />
          Email
        </CardTitle>
        <CardDescription>
          Last 7 days: {stats.sent} sent{stats.pending > 0 && `, ${stats.pending} waiting`}
          {stats.failed > 0 && <span className="text-destructive">, {stats.failed} failed</span>}.
        </CardDescription>
        <CardAction className="flex gap-2">
          {stats.failed > 0 && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => retryFailedEmails())}>
              Retry failed
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => sendTestEmail())}>
            <Send /> Send me a test
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveEmailSettings({ senderName: name, replyTo: reply }));
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="sender">Sender name</Label>
            <Input id="sender" value={name} maxLength={60} placeholder="Fountline Digital" onChange={(e) => setName(e.target.value)} />
            <p className="text-xs text-muted-foreground">Shown as who the email is from. The address stays the same.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="reply">Reply-to address</Label>
            <Input id="reply" type="email" value={reply} placeholder="support@fountlinedigital.com" onChange={(e) => setReply(e.target.value)} />
            <p className="text-xs text-muted-foreground">Where replies go. Leave empty to use the sending address.</p>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" disabled={pending || (name === senderName && reply === replyTo)}>
              Save
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

type EmailEvent = { key: string; label: string; description: string; audience: "Team" | "Clients" };

export function EmailRulesCard({ events, enabled, offEvents }: { events: EmailEvent[]; enabled: boolean; offEvents: string[] }) {
  const { pending, run } = useRun();
  const [on, setOn] = useState(enabled);
  const [off, setOff] = useState<string[]>(offEvents);
  const dirty = on !== enabled || JSON.stringify([...off].sort()) !== JSON.stringify([...offEvents].sort());
  const groups = (["Team", "Clients"] as const).map((a) => ({ audience: a, items: events.filter((e) => e.audience === a) }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>What gets emailed</CardTitle>
        <CardDescription>
          Switches for everyone. An event turned off here never sends email, even if someone has it ticked in their own settings. The bell isn't affected.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <label className="flex items-start gap-3 rounded-lg border p-3">
          <Checkbox className="mt-0.5" checked={on} onCheckedChange={(c) => setOn(Boolean(c))} />
          <span>
            <span className="text-sm font-medium">Send notification emails</span>
            <span className="block text-xs text-muted-foreground">
              Untick to stop all notification emails (team and clients). Sign-in links and invites still go out.
            </span>
          </span>
        </label>

        <div className={on ? "space-y-5" : "pointer-events-none space-y-5 opacity-50"}>
          {groups.map((g) => (
            <div key={g.audience} className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{g.audience}</p>
                <div className="flex gap-1">
                  <Button size="xs" variant="ghost" type="button" onClick={() => setOff((s) => s.filter((k) => !g.items.some((e) => e.key === k)))}>
                    All on
                  </Button>
                  <Button size="xs" variant="ghost" type="button" onClick={() => setOff((s) => [...new Set([...s, ...g.items.map((e) => e.key)])])}>
                    All off
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.items.map((e) => (
                  <label key={e.key} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={!off.includes(e.key)}
                      onCheckedChange={(c) => setOff((s) => (c ? s.filter((k) => k !== e.key) : [...s, e.key]))}
                    />
                    <span>
                      <span className="font-medium">{e.label}</span>
                      <span className="block text-xs text-muted-foreground">{e.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button
            variant="ghost"
            disabled={!dirty || pending}
            onClick={() => {
              setOn(enabled);
              setOff(offEvents);
            }}
          >
            Reset
          </Button>
          <Button disabled={!dirty || pending} onClick={() => run(() => saveEmailRules({ enabled: on, offEvents: off }))}>
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function EventPicker({ events, chosen, onChange }: { events: EventOpt[]; chosen: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-2">
      {events.map((e) => (
        <label key={e.value} className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={chosen.includes(e.value)}
            onCheckedChange={(c) => onChange(c ? [...chosen, e.value] : chosen.filter((x) => x !== e.value))}
          />
          <span>
            <span className="font-medium">{e.label}</span>
            <span className="block text-xs text-muted-foreground">{e.hint}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

function HookDialog({ open, onOpenChange, hook, events, teams }: { open: boolean; onOpenChange: (o: boolean) => void; hook?: Hook; events: EventOpt[]; teams: Team[] }) {
  const { pending, run } = useRun();
  const [name, setName] = useState(hook?.name ?? "");
  const [url, setUrl] = useState("");
  const [chosen, setChosen] = useState<string[]>(hook?.events ?? events.map((e) => e.value));
  const [depts, setDepts] = useState<string[]>(hook?.teamRoleIds ?? []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{hook ? `Edit ${hook.name}` : "Add a Discord channel"}</DialogTitle>
          <DialogDescription>
            In Discord: channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL. Paste it here.
          </DialogDescription>
        </DialogHeader>
        <form
          id="hook-form"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => (hook ? updateWebhook(hook.id, { name, events: chosen, url: url || undefined, teamRoleIds: depts }) : addWebhook({ name, url, events: chosen, teamRoleIds: depts })),
              (r) => r.ok && onOpenChange(false),
            );
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="hook-name">Name</Label>
            <Input id="hook-name" value={name} placeholder="#projects" onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hook-url">Webhook URL</Label>
            <Input
              id="hook-url"
              type="url"
              value={url}
              placeholder={hook ? "Leave empty to keep the current one" : "https://discord.com/api/webhooks/…"}
              onChange={(e) => setUrl(e.target.value)}
              required={!hook}
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">Stored encrypted. Anyone with this link can post to the channel, so don't share it.</p>
          </div>
          <div className="grid gap-1.5">
            <Label>Post when</Label>
            <EventPicker events={events} chosen={chosen} onChange={setChosen} />
          </div>
          <div className="grid gap-1.5">
            <Label>Departments</Label>
            <p className="text-xs text-muted-foreground">
              Leave all unticked for everything. Tick departments to only post tickets, leads and client replies from those team roles (events without a department, like new projects, are skipped).
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {teams.map((t) => (
                <label key={t.value} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={depts.includes(t.value)} onCheckedChange={(c) => setDepts((s) => (c ? [...s, t.value] : s.filter((x) => x !== t.value)))} />
                  {t.label}
                </label>
              ))}
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="hook-form" disabled={pending}>
            {hook ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DiscordCard({ hooks, events, teams }: { hooks: Hook[]; events: EventOpt[]; teams: Team[] }) {
  const { pending, run } = useRun();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Hook | null>(null);
  const [removing, setRemoving] = useState<Hook | null>(null);
  const label = (key: string) => events.find((e) => e.value === key)?.label ?? key;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Discord</CardTitle>
        <CardDescription>Post team updates to Discord channels. These go to the channel, not to individual people.</CardDescription>
        <CardAction>
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> Add channel
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-2">
        {hooks.length === 0 && <p className="text-sm text-muted-foreground">No channels yet.</p>}
        {hooks.map((h) => (
          <div key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {h.name}
                {!h.isActive && <Badge variant="outline">Paused</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                {h.teamRoleIds.length ? `${h.teamRoleIds.map((id) => teams.find((t) => t.value === id)?.label ?? "removed role").join(", ")} only · ` : "All departments · "}
                {h.events.map(label).join(" · ")}
              </p>
            </div>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => testWebhook(h.id))}>
              Test
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`More for ${h.name}`} />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setEditing(h)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => run(() => updateWebhook(h.id, { isActive: !h.isActive }))}>{h.isActive ? "Pause" : "Turn on"}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setRemoving(h)}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </CardContent>

      {adding && <HookDialog open onOpenChange={setAdding} events={events} teams={teams} />}
      {editing && <HookDialog key={editing.id} open hook={editing} onOpenChange={(o) => !o && setEditing(null)} events={events} teams={teams} />}

      <AlertDialog open={Boolean(removing)} onOpenChange={(o: boolean) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>The portal stops posting there. The webhook itself stays in Discord until you delete it there.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={() => removing && run(() => deleteWebhook(removing.id), () => setRemoving(null))}>
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
