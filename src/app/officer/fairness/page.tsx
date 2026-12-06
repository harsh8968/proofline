import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { impactRatios, MIN_GROUP, type GroupStat } from "@/lib/engine/fairness";
import { Card, PageHeader, Pill } from "@/components/ui";

interface AppRow { gender: string; category: string; branch: string; shortlisted: boolean; offered: boolean; drive: string; pending: boolean }
const DIMS = [["gender", "Gender"], ["category", "Category"], ["branch", "Branch"]] as const;

function Table({ stats }: { stats: GroupStat[] }) {
  return (
    <table className="tbl">
      <thead><tr><th>Group</th><th>n</th><th>Selected</th><th>Rate</th><th>Impact ratio</th></tr></thead>
      <tbody>
        {stats.map((s) => (
          <tr key={s.group}>
            <td className="font-medium">{s.group}</td>
            <td className="font-mono text-xs">{s.n}</td>
            <td className="font-mono text-xs">{s.selected}</td>
            <td className="font-mono text-xs">{Math.round(s.rate * 100)}%</td>
            <td>
              <span className="flex items-center gap-2">
                <span className="relative h-2 w-24 rounded-full bg-line"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, s.impactRatio * 100)}%`, background: s.flagged ? "var(--color-expired)" : s.watch ? "var(--color-observed)" : "var(--color-verified)" }} /><span className="absolute inset-y-[-3px] w-px bg-ink" style={{ left: "80%" }} title="0.8 threshold" /></span>
                <span className="font-mono text-xs">{s.impactRatio.toFixed(2)}</span>
                {s.flagged && <Pill tone="bad">review</Pill>}
                {s.watch && <Pill tone="warn">watch</Pill>}
                {s.lowSample && <Pill>n&lt;{MIN_GROUP}</Pill>}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function Fairness() {
  const u = await requireRole("officer", "dept_head");
  const apps = await withTenant(u.tenant_id, (tx) => rows<AppRow>(tx,
    `select s.gender, s.category, s.branch, d.title || ' · ' || c.name drive, d.status = 'shortlisting' pending,
       (a.shortlisted_at is not null or a.stage in ('proposed_shortlist','interview','offered','accepted')) shortlisted, a.stage in ('offered','accepted') offered
     from applications a join students s on s.id=a.student_id join drives d on d.id=a.drive_id join companies c on c.id=d.company_id`));
  const done = apps.filter((a) => !a.pending);
  const pending = apps.filter((a) => a.pending);
  const sections = [
    { title: "Shortlisting (completed drives)", data: done, key: "shortlisted" as const },
    { title: "Offers (completed drives)", data: done, key: "offered" as const },
    ...(pending.length ? [{ title: `Proposed shortlist awaiting approval: ${pending[0].drive}`, data: pending, key: "shortlisted" as const }] : []),
  ];
  const all = sections.flatMap((s) => DIMS.flatMap(([k]) => impactRatios(s.data.map((a) => ({ group: a[k], selected: a[s.key] }))).map((g) => ({ ...g, where: s.title, dim: k }))));
  const flags = all.filter((g) => g.flagged).map((g) => `${g.where}: ${g.dim} ${g.group} (impact ratio ${g.impactRatio.toFixed(2)}, ${g.selected}/${g.n} selected)`);
  const watching = all.filter((g) => g.watch).length;

  return (
    <>
      <PageHeader eyebrow="Four-fifths rule · NYC LL 144 / EU AI Act direction" title="Fairness check">
        Selection rates are compared across gender, category and branch. A group below 80% of the best group&rsquo;s rate (impact ratio under 0.8) is flagged for human review when the gap is also statistically significant (two-proportion z-test, p &lt; 0.05); otherwise it is marked &ldquo;watch&rdquo;. Flags are signals to investigate, not automatic conclusions.
      </PageHeader>
      {flags.length > 0 ? (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-expired">
          <p className="font-medium">{flags.length} significant disparity flag(s) need review{watching ? ` · ${watching} more on watch (below 0.8, not yet significant)` : ""}</p>
          <ul className="mt-1 list-disc pl-5">{flags.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      ) : <p className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-verified">No group falls below the four-fifths threshold.</p>}
      {sections.map((s) => (
        <section key={s.title} className="mb-6">
          <h2 className="mb-2 font-display text-xl font-bold">{s.title} <span className="font-mono text-sm font-normal text-ink-2">{s.data.length} applications</span></h2>
          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {DIMS.map(([k, label]) => (
              <Card key={k} eyebrow={label}><Table stats={impactRatios(s.data.map((a) => ({ group: a[k], selected: a[s.key] })))} /></Card>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
