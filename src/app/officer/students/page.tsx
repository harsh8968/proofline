import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import type { Factor } from "@/lib/engine/predict";
import { reviewRisk, runPredictiveAgent } from "@/app/actions/officer";
import { cohort, readinessOf } from "@/lib/services/metrics";
import { ROLE_BY_ID } from "@/lib/taxonomy";
import { Card, Flash, Meter, PageHeader, Pill } from "@/components/ui";

export default async function Students({ searchParams }: { searchParams: Promise<{ msg?: string; q?: string }> }) {
  const { msg, q } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const scope = u.role === "dept_head" ? u.branch : null;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    c: await cohort(tx, scope),
    mocks: await rows<{ student_id: string; pct: number }>(tx, "select distinct on (student_id) student_id, (report->>'totalPct')::int pct from mock_attempts where stage='done' order by student_id, completed_at desc"),
    flags: await rows<{ id: number; student_id: string; probability: string; factors: Factor[]; status: string; mentor: string | null }>(tx, "select * from risk_flags order by probability"),
  }));
  const mock = new Map(d.mocks.map((m) => [m.student_id, m.pct]));
  const names = new Map(d.c.map((s) => [s.id, s]));
  const proposed = d.flags.filter((f) => f.status === "proposed" && names.has(f.student_id));
  const list = d.c.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase())).map((s) => ({ ...s, ready: readinessOf(s) })).sort((a, b) => a.ready - b.ready);

  return (
    <>
      <PageHeader eyebrow={`Batch 2027${scope ? ` · ${scope}` : ""} · ${d.c.length} students`} title="Students"
        actions={<form action={runPredictiveAgent}><button className="btn btn-primary">Run predictive placement agent</button></form>}>
        The predictive agent proposes students for early support. No student is labelled until you review the reasons and confirm.
      </PageHeader>
      <Flash msg={msg} />

      {proposed.length > 0 && (
        <Card className="mb-5" eyebrow="Needs your review" title={`${proposed.length} students proposed for early support`}>
          <div className="divide-y divide-line">
            {proposed.map((f) => (
              <div key={f.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <Link href={`/officer/students/${f.student_id}`} className="font-medium underline-offset-2 hover:underline">{names.get(f.student_id)?.name}</Link>
                  <span className="ml-2 font-mono text-xs text-ink-2">{names.get(f.student_id)?.branch} · {Math.round(Number(f.probability) * 100)}% placement likelihood</span>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {f.factors.map((x) => <li key={x.label}><Pill tone={x.contribution < 0 ? "bad" : "good"}>{x.label}: {x.detail}</Pill></li>)}
                  </ul>
                </div>
                {u.role === "officer" && (
                  <form action={reviewRisk} className="flex gap-2">
                    <input type="hidden" name="flag" value={f.id} />
                    <input name="mentor" className="input w-40" placeholder="Assign mentor" aria-label="Mentor" defaultValue="Prof. R. Kale" />
                    <button name="decision" value="confirm" className="btn btn-ok">Confirm</button>
                    <button name="decision" value="dismiss" className="btn">Dismiss</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <form className="mb-3 flex max-w-sm gap-2"><input name="q" defaultValue={q} className="input" placeholder="Search by name" aria-label="Search students" /><button className="btn">Search</button></form>
        <table className="tbl">
          <thead><tr><th>Student</th><th>Branch</th><th>Target role</th><th className="w-48">Readiness</th><th>Mock</th><th>CGPA</th><th>Support</th></tr></thead>
          <tbody>
            {list.map((s) => {
              const flag = d.flags.find((f) => f.student_id === s.id && f.status === "confirmed");
              return (
                <tr key={s.id}>
                  <td><Link className="font-medium hover:underline" href={`/officer/students/${s.id}`}>{s.name}</Link></td>
                  <td className="font-mono text-xs">{s.branch}</td>
                  <td className="text-xs">{ROLE_BY_ID[s.target_role]?.name}</td>
                  <td><Meter value={s.ready} /></td>
                  <td className="font-mono text-xs">{mock.has(s.id) ? `${mock.get(s.id)}%` : "—"}</td>
                  <td className="font-mono text-xs">{s.cgpa}{s.backlogs ? <span className="text-expired"> · {s.backlogs}B</span> : ""}</td>
                  <td>{flag ? <Pill tone="accent">Mentor: {flag.mentor}</Pill> : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
