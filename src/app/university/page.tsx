import { requireRole } from "@/lib/auth";
import { rows, withSystem, withTenant } from "@/lib/db";
import { metrics, type Metrics } from "@/lib/services/metrics";
import { Card, PageHeader, Stat } from "@/components/ui";

// University scope sees per-college aggregates only. Each college is queried inside its own RLS scope;
// no student-level rows cross the tenant boundary.
export default async function University() {
  const u = await requireRole("uni_admin");
  const colleges = await withSystem((tx) => rows<{ id: string; name: string; city: string; config: { storage?: string } }>(tx, "select id, name, city, config from tenants where university_id=$1 order by name", [u.university_id]));
  const per: (typeof colleges[number] & { m: Metrics })[] = [];
  for (const c of colleges) per.push({ ...c, m: await withTenant(c.id, (tx) => metrics(tx)) });
  const total = per.reduce((a, c) => a + c.m.students, 0);
  const placed = per.reduce((a, c) => a + c.m.placed, 0);
  const wavg = (k: keyof Metrics) => Math.round(per.reduce((a, c) => a + Number(c.m[k]) * c.m.students, 0) / Math.max(1, total));

  return (
    <>
      <PageHeader eyebrow="Western State Technical University · multi-college rollout" title="University overview">
        Aggregates across affiliated colleges. Each college remains a separate, isolated tenant. This view never reads individual student records.
      </PageHeader>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Colleges live" value={per.length} note="Pilot → university rollout" />
        <Stat label="Final-year students" value={total} />
        <Stat label="Placement rate" value={total ? Math.round((placed / total) * 100) : 0} unit="%" note={`${placed} placed`} />
        <Stat label="Verified skill coverage" value={wavg("verifiedCoverage")} unit="%" note="Student-weighted" />
        <Stat label="Skill-gap closure" value={wavg("gapClosure")} unit="%" />
      </div>
      <Card className="mt-5" eyebrow="Per-college" title="Compare colleges">
        <table className="tbl">
          <thead><tr><th>College</th><th>Students</th><th>Placement</th><th>Skill coverage</th><th>Gap closure</th><th>Shortlist → offer</th><th>Time to shortlist</th><th>Recruiter engagement</th><th>Storage</th></tr></thead>
          <tbody>
            {per.map((c) => (
              <tr key={c.id}>
                <td><span className="font-medium">{c.name}</span><span className="block text-xs text-ink-2">{c.city}</span></td>
                <td className="font-mono">{c.m.students}</td>
                <td className="font-mono">{c.m.placementRate}%</td>
                <td className="font-mono">{c.m.verifiedCoverage}%</td>
                <td className="font-mono">{c.m.gapClosure}%</td>
                <td className="font-mono">{c.m.shortlistToOffer}%</td>
                <td className="font-mono">{c.m.timeToShortlist}d</td>
                <td className="font-mono">{c.m.recruiterEngagement}</td>
                <td className="font-mono text-xs">{c.config.storage ?? "shared-rls"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
