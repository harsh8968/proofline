import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { marketTrends } from "@/lib/engine/gap";
import { addJD, runIndustryAgent } from "@/app/actions/officer";
import { cohort } from "@/lib/services/metrics";
import { skillName } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, fmtDate, Field } from "@/components/ui";

export default async function Market({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    jobs: await rows<{ skills: string[]; posted_at: string }>(tx, "select skills, posted_at from market_jobs union all select skills, posted_at from job_descriptions"),
    jds: await rows<{ id: number; title: string; skills: string[]; posted_at: string; company: string | null }>(tx, "select j.id, j.title, j.skills, j.posted_at, c.name company from job_descriptions j left join companies c on c.id=j.company_id order by j.id desc limit 8"),
    companies: await rows<{ id: string; name: string }>(tx, "select id, name from companies order by name"),
    c: await cohort(tx),
  }));
  const trends = marketTrends(d.jobs).slice(0, 18);
  const cov = (k: string) => Math.round((d.c.filter((s) => s.states[k] === "verified").length / Math.max(1, d.c.length)) * 100);

  return (
    <>
      <PageHeader eyebrow={`Industry skill-gap profiler · ${d.jobs.length} job postings`} title="Live demand vs what the batch can prove"
        actions={<form action={runIndustryAgent}><button className="btn btn-primary">Run industry gap agent</button></form>}>
        The agent scans job descriptions (industry feed plus your recruiters&rsquo; JDs), finds rising skills, and compares them with the batch&rsquo;s verified skills. Gaps of 20+ points become training proposals for you to approve.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card eyebrow="Last 90 days vs the 270 days before" title="Skill demand">
          <table className="tbl">
            <thead><tr><th>Skill</th><th>Demand in new jobs</th><th>Trend</th><th>Batch verified</th><th>Gap</th></tr></thead>
            <tbody>
              {trends.map((t) => {
                const c = cov(t.skill), gap = t.recentPct - c;
                return (
                  <tr key={t.skill}>
                    <td className="font-medium">{skillName(t.skill)}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <span className="relative h-2 w-28 overflow-hidden rounded-full bg-line"><span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${t.recentPct}%` }} /><span className="absolute inset-y-0 left-0 bg-verified/70" style={{ width: `${Math.min(c, t.recentPct)}%` }} /></span>
                        <span className="font-mono text-xs">{t.recentPct}%</span>
                      </span>
                    </td>
                    <td className="font-mono text-xs">{t.priorPct}% → {t.recentPct}% {t.rising && <Pill tone="warn">rising</Pill>}</td>
                    <td className="font-mono text-xs">{c}%</td>
                    <td>{gap >= 20 ? <Pill tone="bad">{gap} pts</Pill> : <span className="font-mono text-xs text-ink-2">{gap > 0 ? `${gap} pts` : "—"}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-2"><span className="inline-block h-2 w-3 bg-ink align-middle" /> demand · <span className="inline-block h-2 w-3 bg-verified/70 align-middle" /> share of batch verified</p>
        </Card>
        <div className="space-y-5">
          <Card surface title="Add a job description" eyebrow="Skills are matched to the taxonomy">
            <form action={addJD} className="space-y-3">
              <Field label="Company"><select name="company" className="input"><option value="">Market (no company)</option>{d.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
              <Field label="Role title"><input name="title" className="input" placeholder="e.g. Backend Engineer" required /></Field>
              <Field label="Job description"><textarea name="text" rows={6} className="input" placeholder="Paste the full text" required /></Field>
              <button className="btn w-full">Parse and add</button>
            </form>
          </Card>
          <Card eyebrow="Recent recruiter JDs" title="Parsed skills">
            <ul className="space-y-2 text-sm">{d.jds.map((j) => <li key={j.id}><span className="font-medium">{j.company ?? "Market"}: {j.title}</span> <span className="font-mono text-xs text-ink-2">{fmtDate(j.posted_at)}</span><p className="text-xs text-ink-2">{j.skills.map(skillName).join(", ")}</p></li>)}</ul>
          </Card>
        </div>
      </div>
    </>
  );
}
