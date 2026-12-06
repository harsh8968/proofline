import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
import { fmtDate } from "@/components/ui";

interface Row { branch: string; n: number; placed: number; higher: number; entre: number; median: string | null; max: string | null; avg: string | null }

export default async function Accreditation() {
  const u = await requireRole("officer", "dept_head");
  const r = await withTenant(u.tenant_id, (tx) => rows<Row>(tx,
    `select coalesce(branch, 'All branches') branch, count(*) n, count(*) filter (where outcome='placed') placed, count(*) filter (where outcome='higher_studies') higher,
       count(*) filter (where outcome='entrepreneur') entre, percentile_cont(0.5) within group (order by outcome_ctc) median, max(outcome_ctc) max, round(avg(outcome_ctc), 2) avg
     from students where batch = 2026 group by rollup(branch) order by branch nulls last`));
  const all = r.at(-1)!;
  const pct = (a: number, b: number) => `${Math.round((Number(a) / Number(b)) * 100)}%`;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from an API route, not a page */}
        <a href="/api/reports/accreditation" className="btn">Download CSV (Excel)</a>
        <PrintButton label="Print / save as PDF" />
      </div>
      <article className="card p-10 print:border-0 print:p-0">
        <p className="eyebrow">Generated {fmtDate(new Date())} by Proofline from placement records</p>
        <h1 className="mt-1 font-display text-3xl font-bold">{u.tenant_name}: Graduate outcomes, Batch 2026</h1>
        <p className="mt-1 text-sm text-ink-2">Formatted for NAAC Criterion 5.2 (Student progression: placement and higher education) and NIRF Graduation Outcomes (placement, higher studies, median salary).</p>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[["Graduates", all.n], ["Placed", `${all.placed} (${pct(all.placed, all.n)})`], ["Higher studies", `${all.higher} (${pct(all.higher, all.n)})`], ["Median salary", `₹${Number(all.median ?? 0).toFixed(1)} LPA`]].map(([k, v]) => (
            <div key={String(k)} className="border-l-2 border-ink pl-3"><p className="eyebrow">{k}</p><p className="font-display text-2xl font-bold">{v}</p></div>
          ))}
        </div>
        <h2 className="mt-8 font-display text-xl font-bold">Branch-wise outcomes</h2>
        <table className="tbl mt-2">
          <thead><tr><th>Branch</th><th>Graduates</th><th>Placed</th><th>Placement %</th><th>Higher studies</th><th>Entrepreneurs</th><th>Median (LPA)</th><th>Highest (LPA)</th><th>Average (LPA)</th></tr></thead>
          <tbody>
            {r.map((x) => (
              <tr key={x.branch} className={x.branch === "All branches" ? "font-semibold" : ""}>
                <td>{x.branch}</td><td className="font-mono">{x.n}</td><td className="font-mono">{x.placed}</td><td className="font-mono">{pct(x.placed, x.n)}</td>
                <td className="font-mono">{x.higher}</td><td className="font-mono">{x.entre}</td><td className="font-mono">{Number(x.median ?? 0).toFixed(1)}</td><td className="font-mono">{Number(x.max ?? 0).toFixed(1)}</td><td className="font-mono">{Number(x.avg ?? 0).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6 text-xs text-ink-2">Salary figures are cost-to-company offers recorded at placement. Higher-studies counts are from student-declared admissions verified by the T&amp;P office. Source records are in the audit trail.</p>
      </article>
    </div>
  );
}
