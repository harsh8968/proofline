import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import type { MockReport } from "@/lib/engine/mock";
import { cohort, metrics, readinessOf } from "@/lib/services/metrics";
import { ROLE_BY_ID } from "@/lib/taxonomy";
import { PrintButton } from "@/components/print-button";
import { Card, PageHeader, Stat } from "@/components/ui";

export default async function Reports() {
  const u = await requireRole("officer", "dept_head");
  const scope = u.role === "dept_head" ? u.branch : null;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    m: await metrics(tx, scope),
    c: await cohort(tx, scope),
    reports: await rows<{ student_id: string; report: MockReport }>(tx, "select distinct on (student_id) student_id, report from mock_attempts where stage='done' order by student_id, completed_at desc"),
    branchPlaced: await rows<{ branch: string; n: number; placed: number }>(tx,
      `select s.branch, count(*) n, count(*) filter (where exists (select 1 from applications a where a.student_id=s.id and a.stage in ('offered','accepted'))) placed from students s where s.batch=2027 group by s.branch order by s.branch`),
    interventions: await rows<{ title: string; before_pct: number; after_pct: number | null }>(tx, "select title, before_pct, after_pct from interventions"),
  }));
  const ids = new Set(d.c.map((s) => s.id));
  const reps = d.reports.filter((r) => ids.has(r.student_id));
  const avg = (i: number) => (reps.length ? Math.round((reps.reduce((a, r) => a + r.report.rounds[i].score / r.report.rounds[i].max, 0) / reps.length) * 100) : 0);
  const weakCount = new Map<string, number>();
  for (const r of reps) for (const w of r.report.weak) weakCount.set(w.label, (weakCount.get(w.label) ?? 0) + 1);
  const needHelp = d.c.map((s) => ({ ...s, ready: readinessOf(s) })).filter((s) => s.ready < 35).sort((a, b) => a.ready - b.ready);

  return (
    <>
      <PageHeader eyebrow={`Cohort report · Batch 2027${scope ? ` · ${scope}` : ""}`} title="Reports & export"
        actions={<>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from an API route, not a page */}
          <a className="btn" href="/api/reports/students">Students (CSV/Excel)</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from an API route, not a page */}
          <a className="btn" href="/api/reports/mock">Mock scores (CSV/Excel)</a>
          <Link className="btn" href="/officer/reports/accreditation">NAAC / NIRF export</Link>
          <PrintButton label="Save as PDF" />
        </>}>
        One view of every outcome metric. CSV files open directly in Excel; &ldquo;Save as PDF&rdquo; prints this page.
      </PageHeader>
      <div className="grid grid-cols-2 gap-y-6 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Placement rate" value={d.m.placementRate} unit="%" />
        <Stat label="Skill coverage" value={d.m.verifiedCoverage} unit="%" />
        <Stat label="Gap closure" value={d.m.gapClosure} unit="%" />
        <Stat label="Offers" value={d.m.offers} />
        <Stat label="Time to shortlist" value={d.m.timeToShortlist} unit="d" />
        <Stat label="Students" value={d.m.students} />
      </div>
      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-3">
        <Card eyebrow={`${reps.length} latest mock drives`} title="Average score per round">
          {["Aptitude", "Machine test", "Interview"].map((n, i) => (
            <div key={n} className="mb-2"><div className="flex justify-between text-sm"><span>{n}</span><span className="font-mono">{avg(i)}%</span></div><span className="block h-2 rounded-full bg-line"><span className="block h-full rounded-full bg-ink" style={{ width: `${avg(i)}%` }} /></span></div>
          ))}
        </Card>
        <Card eyebrow="From mock reports" title="Top weak topics">
          <ol className="space-y-1 text-sm">{[...weakCount].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, n]) => <li key={k} className="flex justify-between"><span>{k}</span><span className="font-mono text-xs">{Math.round((n / Math.max(1, reps.length)) * 100)}% of students</span></li>)}</ol>
        </Card>
        <Card eyebrow="Before vs after" title="Training impact">
          <ul className="space-y-1 text-sm">{d.interventions.map((i) => <li key={i.title} className="flex justify-between"><span>{i.title}</span><span className="font-mono text-xs">{i.before_pct}% → {i.after_pct ?? "…"}% weak</span></li>)}</ul>
        </Card>
      </div>
      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_1.4fr]">
        <Card eyebrow="Branch-wise" title="Placement so far">
          <table className="tbl"><thead><tr><th>Branch</th><th>Students</th><th>Placed</th><th>Rate</th></tr></thead>
            <tbody>{d.branchPlaced.map((b) => <tr key={b.branch}><td>{b.branch}</td><td className="font-mono">{b.n}</td><td className="font-mono">{b.placed}</td><td className="font-mono">{Math.round((Number(b.placed) / Number(b.n)) * 100)}%</td></tr>)}</tbody>
          </table>
        </Card>
        <Card eyebrow={`Readiness below 35% · ${needHelp.length} students`} title="Students needing help">
          <table className="tbl"><thead><tr><th>Student</th><th>Branch</th><th>Target</th><th>Readiness</th></tr></thead>
            <tbody>{needHelp.slice(0, 15).map((s) => <tr key={s.id}><td><Link className="hover:underline" href={`/officer/students/${s.id}`}>{s.name}</Link></td><td className="font-mono text-xs">{s.branch}</td><td className="text-xs">{ROLE_BY_ID[s.target_role]?.name}</td><td className="font-mono text-xs">{s.ready}%</td></tr>)}</tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
