import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { one, rows, withTenant } from "@/lib/db";
import { HEAT_SKILLS, cohort, heatmap, metrics } from "@/lib/services/metrics";
import { skillName } from "@/lib/taxonomy";
import { Card, PageHeader, Pill, Stat, fmtDate } from "@/components/ui";

function heatColor(weak: number): string {
  if (weak < 0) return "transparent";
  // White → amber → red as the share of students without verification grows.
  const a = weak / 100;
  return `color-mix(in oklab, var(--color-expired) ${Math.round(a * 85)}%, color-mix(in oklab, var(--color-observed) ${Math.round((1 - a) * 35)}%, white))`;
}

export default async function OfficerHome() {
  const u = await requireRole("officer", "dept_head");
  const scope = u.role === "dept_head" ? u.branch : null;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    m: await metrics(tx, scope),
    c: await cohort(tx, scope),
    pending: await one<{ n: number; c: number }>(tx, "select count(*) n, count(*) filter (where affects_candidacy) c from agent_actions where status='proposed'"),
    risk: await one<{ n: number }>(tx, "select count(*) n from risk_flags where status='proposed'"),
    appeals: await one<{ n: number }>(tx, "select count(*) n from appeals where status='open'"),
    interventions: await rows<{ title: string; skill: string; held_on: string; cohort: string; before_pct: number; after_pct: number | null }>(tx, "select * from interventions order by held_on desc"),
  }));
  const hm = heatmap(d.c);
  const pending = Number(d.pending?.n ?? 0);

  return (
    <>
      <PageHeader eyebrow={`${u.tenant_name}${scope ? ` · ${scope} department view` : ""} · Batch 2027`} title="Placement command view"
        actions={<><Link href="/officer/reports" className="btn">Reports & export</Link><Link href="/officer/agents" className="btn btn-primary">Review approvals ({pending})</Link></>}>
        Every number below is computed from verified evidence and live drive records. Each figure links to the data behind it.
      </PageHeader>

      {(pending > 0 || Number(d.risk?.n) > 0 || Number(d.appeals?.n) > 0) && (
        <div className="mb-5 flex flex-wrap gap-2 text-sm">
          {pending > 0 && <Link href="/officer/agents" className="rounded-full border border-violet/40 bg-violet-soft px-3 py-1 text-violet">{pending} agent proposal(s) waiting · {d.pending?.c} affect candidacy</Link>}
          {Number(d.risk?.n) > 0 && <Link href="/officer/students" className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-observed">{d.risk?.n} early-support flags to review</Link>}
          {Number(d.appeals?.n) > 0 && <Link href="/officer/rules" className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-expired">{d.appeals?.n} open appeal(s)</Link>}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Placement rate" value={d.m.placementRate} unit="%" note={`${d.m.placed} of ${d.m.students} placed`} tone={d.m.placementRate >= 60 ? "good" : "warn"} />
        <Stat label="Verified skill coverage" value={d.m.verifiedCoverage} unit="%" note="Core role skills verified" />
        <Stat label="Skill-gap closure" value={d.m.gapClosure} unit="%" note="Learning-path gaps now verified" />
        <Stat label="Shortlist → offer" value={d.m.shortlistToOffer} unit="%" note={`${d.m.offers} offers so far`} />
        <Stat label="Time to shortlist" value={d.m.timeToShortlist} unit="d" note="Application → shortlist" />
        <Stat label="Recruiter engagement" value={d.m.recruiterEngagement} unit="/100" note="Activity + reply rate" />
      </div>

      <Card className="mt-5" eyebrow="Cohort skill heatmap" title="Where the batch isn't verified yet"
        actions={<span className="text-xs text-ink-2">% of students whose target role needs the skill but who aren&rsquo;t verified in it</span>}>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-sm">
            <thead><tr><th className="w-20" />{HEAT_SKILLS.map((k) => <th key={k} className="px-1 pb-1 text-left align-bottom font-mono text-[10px] font-normal uppercase tracking-wider text-ink-2">{skillName(k).replace("Data Structures & Algorithms", "DSA").replace(" & Databases", "")}</th>)}</tr></thead>
            <tbody>
              {hm.branches.map((b) => (
                <tr key={b}>
                  <th className={`pr-2 text-left font-mono text-xs ${b === "All" ? "font-bold" : "font-normal"}`}>{b}</th>
                  {HEAT_SKILLS.map((k) => {
                    const c = hm.cells[b][k];
                    return (
                      <td key={k} className="h-11 min-w-14 rounded-md text-center font-mono text-xs tabular-nums" style={{ background: heatColor(c.weak), color: c.weak > 55 ? "white" : "var(--color-ink)" }} title={c.n ? `${c.weak}% of ${c.n} students not verified` : "No students need this skill"}>
                        {c.weak < 0 ? <span className="text-ink-2/50">·</span> : `${c.weak}%`}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card eyebrow="Training interventions" title="Before vs after">
          <table className="tbl">
            <thead><tr><th>Intervention</th><th>Cohort</th><th>Weak before</th><th>Weak after</th></tr></thead>
            <tbody>
              {d.interventions.map((i) => (
                <tr key={i.title}>
                  <td><span className="font-medium">{i.title}</span><span className="block text-xs text-ink-2">{fmtDate(i.held_on)}</span></td>
                  <td className="text-xs">{i.cohort}</td>
                  <td className="font-mono">{i.before_pct}%</td>
                  <td className="font-mono">{i.after_pct == null ? <Pill tone="violet">planned</Pill> : <span className="text-verified">{i.after_pct}% ↓{i.before_pct - i.after_pct}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card eyebrow="Agents" title="What the AI did, and what's waiting on you">
          <ul className="space-y-2 text-sm">
            <li><Link className="text-violet underline" href="/officer/market">Industry skill-gap agent</Link>: compares live job demand with the batch&rsquo;s verified skills.</li>
            <li><Link className="text-violet underline" href="/officer/students">Predictive placement agent</Link>: forecasts the placement rate and proposes students for early support.</li>
            <li><Link className="text-violet underline" href="/officer/drives">Eligibility agent</Link>: applies versioned rules to every student; the officer publishes the list.</li>
            <li><Link className="text-violet underline" href="/officer/mail">Scheduling agent</Link>: reads company replies and proposes clash-free slots.</li>
            <li><Link className="text-violet underline" href="/officer/mock">Interview agent</Link>: drafts role questions that stay hidden until approved.</li>
          </ul>
          <p className="mt-3 rounded-md bg-paper px-3 py-2 text-xs text-ink-2">Anything that affects a student&rsquo;s chances waits for a T&amp;P officer. Every agent action is in the audit trail.</p>
        </Card>
      </div>
    </>
  );
}
