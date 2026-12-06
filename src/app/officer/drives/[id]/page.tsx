import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { one, rows, withTenant } from "@/lib/db";
import { describeRule, type Rule, type RuleResult } from "@/lib/engine/eligibility";
import { approveShortlist, overrideDecision, publishEligibility, runEligibility, setStage } from "@/app/actions/officer";
import { ROLE_BY_ID, skillName } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, fmtDate } from "@/components/ui";

export default async function DriveDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; show?: string }> }) {
  const { id } = await params;
  const { msg, show } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const driveId = Number(id);
  const d = await withTenant(u.tenant_id, async (tx) => {
    const drive = await one<{ id: number; title: string; company: string; role: string; ctc: string; status: string; rules: Rule[]; rule_name: string; version: number; jd_skills: string[] }>(tx,
      "select d.*, c.name company, r.rules, r.name rule_name, r.version from drives d join companies c on c.id=d.company_id join rule_sets r on r.id=d.rule_set_id where d.id=$1", [driveId]);
    if (!drive) return null;
    return {
      drive,
      decisions: await rows<{ id: number; student_id: string; name: string; branch: string; eligible: boolean; status: string; rule_version: number; results: RuleResult[]; override_reason: string | null }>(tx,
        "select e.*, s.name, s.branch from eligibility_decisions e join students s on s.id=e.student_id where e.drive_id=$1 order by e.eligible, s.name", [driveId]),
      apps: await rows<{ id: number; student_id: string; name: string; branch: string; stage: string; recruiter_note: string | null; applied_at: string }>(tx,
        "select a.*, s.name, s.branch from applications a join students s on s.id=a.student_id where a.drive_id=$1 order by a.stage, s.name", [driveId]),
      events: await rows<{ kind: string; starts_at: string; venue: string }>(tx, "select * from drive_events where drive_id=$1 order by starts_at", [driveId]),
    };
  });
  if (!d) notFound();
  const pending = d.decisions.filter((x) => x.status === "pending_review").length;
  const eligible = d.decisions.filter((x) => x.eligible).length;
  const proposed = d.apps.filter((a) => a.stage === "proposed_shortlist");
  const shown = show === "all" ? d.decisions : d.decisions.slice(0, 25);
  const canDecide = u.role === "officer";

  return (
    <>
      <PageHeader eyebrow={`${d.drive.company} · ₹${d.drive.ctc} LPA · ${ROLE_BY_ID[d.drive.role]?.name}`} title={d.drive.title}>
        Rules: <strong className="text-ink">{d.drive.rule_name} v{d.drive.version}</strong>. {d.drive.rules.map(describeRule).join(" · ")}
        <span className="mt-1 block text-xs">Events: {d.events.map((e) => `${e.kind} ${fmtDate(e.starts_at)} (${e.venue})`).join(" · ")}</span>
      </PageHeader>
      <Flash msg={msg} />

      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[1.4fr_1fr]">
        <Card eyebrow={`${eligible} eligible of ${d.decisions.length}${pending ? ` · ${pending} awaiting review` : ""}`} title="Eligibility decisions"
          actions={<div className="flex gap-2">
            <form action={runEligibility}><input type="hidden" name="drive" value={driveId} /><button className="btn">Run eligibility agent</button></form>
            {pending > 0 && canDecide && <form action={publishEligibility}><input type="hidden" name="drive" value={driveId} /><button className="btn btn-ok">Approve &amp; publish</button></form>}
          </div>}>
          <table className="tbl">
            <thead><tr><th>Student</th><th>Result</th><th>Failed rule</th><th>Status</th>{canDecide && <th>Override</th>}</tr></thead>
            <tbody>
              {shown.map((x) => {
                const failed = x.results.filter((r) => !r.pass);
                return (
                  <tr key={x.id}>
                    <td><span className="font-medium">{x.name}</span><span className="block font-mono text-xs text-ink-2">{x.branch} · rules v{x.rule_version}</span></td>
                    <td><Pill tone={x.eligible ? "good" : "bad"}>{x.eligible ? "Eligible" : "Not eligible"}</Pill></td>
                    <td className="text-xs">{failed.map((r) => r.plain).join(" ") || "—"}{x.override_reason && <span className="block text-accent">Override: {x.override_reason}</span>}</td>
                    <td className="text-xs">{x.status.replace("_", " ")}</td>
                    {canDecide && (
                      <td>
                        <form action={overrideDecision} className="flex gap-1">
                          <input type="hidden" name="decision" value={x.id} /><input type="hidden" name="eligible" value={String(!x.eligible)} /><input type="hidden" name="back" value={`/officer/drives/${driveId}`} />
                          <input name="reason" className="input w-28 text-xs" placeholder="Reason" aria-label="Override reason" />
                          <button className="btn text-xs">{x.eligible ? "Exclude" : "Include"}</button>
                        </form>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {d.decisions.length > 25 && show !== "all" && <Link href={`?show=all`} className="mt-2 inline-block text-sm text-accent underline">Show all {d.decisions.length}</Link>}
        </Card>

        <div className="space-y-10">
          {proposed.length > 0 && (
            <Card eyebrow="Recruiter proposed" title={`Shortlist of ${proposed.length}: needs your approval`}>
              <form action={approveShortlist}>
                <input type="hidden" name="drive" value={driveId} />
                <ul className="mb-3 max-h-72 space-y-1 overflow-y-auto text-sm">
                  {proposed.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span>{a.name} <span className="font-mono text-xs text-ink-2">{a.branch}</span>{a.recruiter_note && <span className="block text-xs text-ink-2">Recruiter: {a.recruiter_note}</span>}</span>
                      <label className="flex items-center gap-1 text-xs text-ink-2"><input type="checkbox" name="remove" value={a.student_id} /> remove</label>
                    </li>
                  ))}
                </ul>
                {canDecide ? <button className="btn btn-ok w-full">Approve shortlist</button> : <p className="text-xs text-ink-2">Only the T&amp;P officer can approve.</p>}
              </form>
              <p className="mt-2 text-xs text-ink-2">Check the <Link className="underline" href="/officer/fairness">fairness monitor</Link> before approving.</p>
            </Card>
          )}
          <Card eyebrow="Applications" title={`${d.apps.length} candidates`}>
            <table className="tbl">
              <thead><tr><th>Candidate</th><th>Stage</th><th /></tr></thead>
              <tbody>
                {d.apps.filter((a) => a.stage !== "proposed_shortlist").map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}<span className="block font-mono text-xs text-ink-2">{a.branch}</span></td>
                    <td><Pill tone={a.stage === "offered" || a.stage === "accepted" ? "good" : a.stage === "rejected" ? "bad" : "neutral"}>{a.stage}</Pill></td>
                    <td>{a.stage === "interview" && canDecide && (
                      <div className="flex gap-1">
                        {(["offered", "rejected"] as const).map((s) => <form key={s} action={setStage}><input type="hidden" name="app" value={a.id} /><input type="hidden" name="drive" value={driveId} /><input type="hidden" name="stage" value={s} /><button className="btn text-xs">{s === "offered" ? "Offer" : "Reject"}</button></form>)}
                      </div>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-ink-2">JD skills: {d.drive.jd_skills.map(skillName).join(", ")}</p>
        </div>
      </div>
    </>
  );
}
