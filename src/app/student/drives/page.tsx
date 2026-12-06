import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { describeRule, evaluate, type RuleResult } from "@/lib/engine/eligibility";
import { appeal, applyDrive } from "@/app/actions/student";
import { listDrives, snapshotFor } from "@/lib/services/drives";
import { ROLE_BY_ID } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, fmtDate } from "@/components/ui";

const STAGE_LABEL: Record<string, string> = { applied: "Applied", proposed_shortlist: "Applied", interview: "Shortlisted · interview", offered: "Offer received", accepted: "Offer accepted", rejected: "Not selected" };

export default async function MyDrives({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    drives: await listDrives(tx, "d.batch = (select batch from students where id=$1)", [sid]),
    snap: await snapshotFor(tx, sid),
    decisions: await rows<{ id: number; drive_id: number; eligible: boolean; status: string; rule_version: number; results: RuleResult[]; override_reason: string | null }>(tx, "select * from eligibility_decisions where student_id=$1", [sid]),
    apps: await rows<{ drive_id: number; stage: string }>(tx, "select drive_id, stage from applications where student_id=$1", [sid]),
    appeals: await rows<{ decision_id: number; status: string; resolution: string | null }>(tx, "select decision_id, status, resolution from appeals where student_id=$1", [sid]),
  }));

  return (
    <>
      <PageHeader eyebrow="My drives" title="Drives, eligibility and why">
        Every check is run against a published, versioned rule set. If a rule fails, you see which one and why, and you can appeal it.
      </PageHeader>
      <Flash msg={msg} />
      <div className="space-y-4">
        {d.drives.map((dr) => {
          const dec = d.decisions.find((x) => x.drive_id === dr.id);
          const live = evaluate(dr.rules, d.snap, Number(dr.ctc));
          const results = dec && dec.status !== "pending_review" ? dec.results : live.results;
          const eligible = dec && dec.status !== "pending_review" ? dec.eligible : live.eligible;
          const official = dec && dec.status !== "pending_review";
          const app = d.apps.find((a) => a.drive_id === dr.id);
          const ap = dec && d.appeals.find((a) => a.decision_id === dec.id);
          const open = ["scheduled", "open"].includes(dr.status);
          return (
            <Card key={dr.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">{dr.company} · ₹{dr.ctc} LPA · {ROLE_BY_ID[dr.role]?.name}</p>
                  <h2 className="font-display text-lg font-bold">{dr.title}</h2>
                  <p className="text-xs text-ink-2">{fmtDate(dr.first_event)} · Rules: {dr.rule_name} v{dr.rule_version} · Status: {dr.status}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Pill tone={eligible ? "good" : "bad"}>{eligible ? "Eligible" : "Not eligible"}</Pill>
                  <span className="text-[11px] text-ink-2">{official ? `Officer-approved decision (${dec!.status})` : "Preview: officer hasn't published the list"}</span>
                  {app ? <Pill tone="violet">{STAGE_LABEL[app.stage] ?? app.stage}</Pill> : open && eligible && (
                    <form action={applyDrive}><input type="hidden" name="drive" value={dr.id} /><button className="btn btn-primary">Apply</button></form>
                  )}
                </div>
              </div>
              <ul className="mt-3 grid gap-1 text-sm md:grid-cols-2">
                {results.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden className={r.pass ? "text-verified" : "text-expired"}>{r.pass ? "✓" : "✗"}</span>
                    <span><span className={r.pass ? "" : "font-medium text-expired"}>{describeRule(r.rule)}.</span> <span className="text-ink-2">{r.plain}</span></span>
                  </li>
                ))}
              </ul>
              {dec?.override_reason && <p className="mt-2 text-xs text-ink-2">Officer note: {dec.override_reason}</p>}
              {official && !eligible && (ap ? (
                <p className="mt-3 text-sm">Appeal: <Pill tone={ap.status === "open" ? "warn" : "neutral"}>{ap.status}</Pill> {ap.resolution}</p>
              ) : (
                <form action={appeal} className="mt-3 flex gap-2">
                  <input type="hidden" name="decision" value={dec!.id} />
                  <input name="reason" className="input" placeholder="Why should this be reviewed? e.g. my backlog was cleared in the re-exam" aria-label="Appeal reason" required minLength={10} />
                  <button className="btn shrink-0">Appeal</button>
                </form>
              ))}
            </Card>
          );
        })}
      </div>
    </>
  );
}
