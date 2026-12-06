import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { createDrive } from "@/app/actions/officer";
import { ROLES } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, fmtDate } from "@/components/ui";

interface Ev { id: number; drive_id: number; kind: string; starts_at: string; ends_at: string; venue: string; company: string; title: string; status: string; upcoming: boolean }

const STATUS_TONE: Record<string, "good" | "warn" | "violet" | "neutral"> = { scheduled: "violet", shortlisting: "warn", interviews: "warn", closed: "neutral" };

export default async function Drives({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    events: await rows<Ev>(tx, "select e.*, c.name company, d.title, d.status, e.ends_at >= now() upcoming from drive_events e join drives d on d.id=e.drive_id join companies c on c.id=d.company_id order by e.starts_at"),
    drives: await rows<{ id: number; title: string; company: string; status: string; ctc: string; apps: number; offers: number; pending: number }>(tx,
      `select d.id, d.title, c.name company, d.status, d.ctc,
        (select count(*) from applications a where a.drive_id=d.id) apps, (select count(*) from applications a where a.drive_id=d.id and a.stage in ('offered','accepted')) offers,
        (select count(*) from eligibility_decisions e where e.drive_id=d.id and e.status='pending_review') pending
       from drives d join companies c on c.id=d.company_id order by d.created_at desc`),
    companies: await rows<{ id: string; name: string }>(tx, "select id, name from companies order by name"),
    rules: await rows<{ id: number; name: string; version: number }>(tx, "select distinct on (name) id, name, version from rule_sets order by name, version desc"),
  }));
  const upcoming = d.events.filter((e) => e.upcoming);
  const byMonth = new Map<string, Ev[]>();
  for (const e of upcoming) {
    const k = new Date(e.starts_at).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
    byMonth.set(k, [...(byMonth.get(k) ?? []), e]);
  }

  return (
    <>
      <PageHeader eyebrow="One calendar, one workflow" title="Drives & calendar">
        Company visits, tests, interviews and offers live in one place. New events are checked against every other event, since all drives draw on the same batch, so clashes can&rsquo;t be booked.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
        <Card eyebrow="Upcoming" title="Calendar">
          {[...byMonth].map(([m, evs]) => (
            <div key={m} className="mb-4">
              <p className="eyebrow mb-1.5">{m}</p>
              <ol className="space-y-1.5">
                {evs.map((e) => {
                  const s = new Date(e.starts_at);
                  return (
                    <li key={e.id} className="flex items-stretch gap-3">
                      <span className="flex w-12 shrink-0 flex-col items-center justify-center rounded-md bg-ink py-1 text-white">
                        <span className="font-display text-lg font-bold leading-none">{s.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                        <span className="font-mono text-[9px] uppercase">{s.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span>
                      </span>
                      <Link href={`/officer/drives/${e.drive_id}`} className="flex-1 rounded-md border border-line px-3 py-1.5 text-sm hover:border-violet">
                        <span className="font-medium">{e.company}</span> · {e.kind}
                        <span className="block font-mono text-[11px] text-ink-2">{s.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}–{new Date(e.ends_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} · {e.venue}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </Card>
        <div className="space-y-5">
          {u.role === "officer" && (
            <Card eyebrow="Clash-checked" title="Schedule a drive">
              <form action={createDrive} className="grid grid-cols-2 gap-2">
                <select name="company" className="input col-span-2" aria-label="Company">{d.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <input name="title" className="input col-span-2" placeholder="Drive title, e.g. Graduate Engineer" required />
                <select name="role" className="input" aria-label="Role">{ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                <input name="ctc" type="number" step="0.1" min="1" className="input" placeholder="CTC (LPA)" required />
                <select name="ruleSet" className="input col-span-2" aria-label="Eligibility rules">{d.rules.map((r) => <option key={r.id} value={r.id}>{r.name} v{r.version}</option>)}</select>
                <input name="date" type="date" className="input" aria-label="Date" required />
                <input name="time" type="time" defaultValue="10:00" className="input" aria-label="Start time" />
                <input name="hours" type="number" min="1" max="10" defaultValue="4" className="input" aria-label="Duration (hours)" />
                <input name="venue" defaultValue="Main Auditorium" className="input" aria-label="Venue" />
                <button className="btn btn-primary col-span-2">Check clashes and schedule</button>
              </form>
            </Card>
          )}
          <Card eyebrow="All drives" title="Pipeline">
            <table className="tbl">
              <thead><tr><th>Drive</th><th>Status</th><th>Apps</th><th>Offers</th></tr></thead>
              <tbody>
                {d.drives.map((x) => (
                  <tr key={x.id}>
                    <td><Link href={`/officer/drives/${x.id}`} className="font-medium hover:underline">{x.company}</Link><span className="block text-xs text-ink-2">{x.title} · ₹{x.ctc} LPA</span></td>
                    <td><Pill tone={STATUS_TONE[x.status] ?? "neutral"}>{x.status}</Pill>{Number(x.pending) > 0 && <span className="block text-[11px] text-observed">{x.pending} decisions to review</span>}</td>
                    <td className="font-mono text-xs">{x.apps}</td>
                    <td className="font-mono text-xs">{x.offers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-2">Past events: {d.events.length - upcoming.length}. Last one {fmtDate(d.events.filter((e) => !e.upcoming).at(-1)?.starts_at)}.</p>
    </>
  );
}
