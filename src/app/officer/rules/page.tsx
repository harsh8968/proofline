import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { describeRule, type Rule, type RuleResult } from "@/lib/engine/eligibility";
import { publishRules, resolveAppeal } from "@/app/actions/officer";
import { Card, Empty, Flash, PageHeader, Pill, fmtDate } from "@/components/ui";

export default async function Rules({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    sets: await rows<{ id: number; name: string; version: number; rules: Rule[]; created_by: string; created_at: string; note: string | null; used: number }>(tx,
      "select r.*, (select count(*) from eligibility_decisions e where e.rule_set_id=r.id) used from rule_sets r order by name, version desc"),
    appeals: await rows<{ id: number; reason: string; status: string; name: string; drive: string; results: RuleResult[]; rule_version: number; inputs: Record<string, unknown>; created_at: string }>(tx,
      `select a.*, s.name, d.title || ' · ' || c.name drive, e.results, e.rule_version, e.inputs from appeals a join eligibility_decisions e on e.id=a.decision_id
       join students s on s.id=a.student_id join drives d on d.id=e.drive_id join companies c on c.id=d.company_id order by a.status, a.created_at desc`),
  }));
  const latest = d.sets.find((s) => s.name === "Standard tech drive");

  return (
    <>
      <PageHeader eyebrow="Declarative eligibility engine" title="Eligibility rules">
        Rules replace spreadsheet filters. Publishing creates a new immutable version; past decisions keep the version and inputs they were made with, so any decision can be reproduced or appealed.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          {d.sets.map((s) => (
            <Card key={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="eyebrow">v{s.version} · {fmtDate(s.created_at)} · by {s.created_by}</p>
                  <h2 className="font-display text-lg font-bold">{s.name} <span className="font-mono text-sm text-violet">v{s.version}</span></h2>
                </div>
                <Pill tone={Number(s.used) ? "neutral" : "violet"}>{Number(s.used) ? `${s.used} decisions · frozen` : "not used yet"}</Pill>
              </div>
              <ul className="mt-2 list-disc pl-5 text-sm">{s.rules.map((r, i) => <li key={i}>{describeRule(r)}</li>)}</ul>
              {s.note && <p className="mt-2 text-xs text-ink-2">Change note: {s.note}</p>}
            </Card>
          ))}
        </div>
        <div className="space-y-5">
          {u.role === "officer" && (
            <Card eyebrow="Publish a new version" title="Edit rules">
              <form action={publishRules} className="space-y-2">
                <input name="name" className="input" defaultValue={latest?.name} placeholder="Rule set name" aria-label="Rule set name" required />
                <textarea name="rules" rows={11} className="input font-mono text-xs" defaultValue={JSON.stringify(latest?.rules ?? [], null, 1)} aria-label="Rules JSON" />
                <input name="note" className="input" placeholder="Why the change? e.g. committee minutes ref" aria-label="Change note" required />
                <p className="text-[11px] text-ink-2">Kinds: min_cgpa, max_backlogs, branches, batch, verified_skills (value: skill ids, optional min), offer_policy (maxOffers, dreamMultiplier).</p>
                <button className="btn btn-primary w-full">Publish new version</button>
              </form>
            </Card>
          )}
          <Card eyebrow="Appeals" title="Student appeals">
            {d.appeals.length ? (
              <ul className="space-y-4">
                {d.appeals.map((a) => (
                  <li key={a.id} className="text-sm">
                    <div className="flex items-center justify-between"><span className="font-medium">{a.name}</span><Pill tone={a.status === "open" ? "warn" : "neutral"}>{a.status}</Pill></div>
                    <p className="text-xs text-ink-2">{a.drive} · rules v{a.rule_version} · inputs: CGPA {String(a.inputs.cgpa)}, {String(a.inputs.backlogs)} backlog(s), {String(a.inputs.branch)}</p>
                    <p className="mt-1">&ldquo;{a.reason}&rdquo;</p>
                    <p className="text-xs text-expired">Failed: {a.results.filter((r) => !r.pass).map((r) => describeRule(r.rule)).join("; ")}</p>
                    {a.status === "open" && u.role === "officer" && (
                      <form action={resolveAppeal} className="mt-2 flex gap-2">
                        <input type="hidden" name="appeal" value={a.id} />
                        <input name="resolution" className="input" placeholder="Resolution note" aria-label="Resolution" />
                        <button name="decision" value="grant" className="btn btn-ok">Grant</button>
                        <button name="decision" value="uphold" className="btn">Uphold</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : <Empty>No appeals.</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
