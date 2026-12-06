import { requireRole } from "@/lib/auth";
import { one, rows, withTenant } from "@/lib/db";
import { giveFeedback, postRequirement, proposeShortlist } from "@/app/actions/recruiter";
import { skillName } from "@/lib/taxonomy";
import { Card, Empty, Flash, PageHeader, Pill, fmtDate, Field } from "@/components/ui";

export default async function RecruiterDrives({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("recruiter");
  const d = await withTenant(u.tenant_id, async (tx) => {
    const ok = await one(tx, "select 1 from recruiter_access where user_id=$1 and status='approved'", [u.id]);
    if (!ok) return null;
    const drives = await rows<{ id: number; title: string; status: string; ctc: string; jd_skills: string[]; first: string }>(tx,
      "select d.*, (select min(starts_at) from drive_events e where e.drive_id=d.id) first from drives d where d.company_id=$1 order by first desc", [u.company_id]);
    const apps = await rows<{ id: number; drive_id: number; student_id: string; name: string; branch: string; stage: string; recruiter_note: string | null; verified: string[] | null }>(tx,
      `select a.id, a.drive_id, a.student_id, s.name, s.branch, a.stage, a.recruiter_note,
         (select jsonb_agg(k.skill) from student_skills k where k.student_id=s.id and k.state='verified') verified
       from applications a join students s on s.id=a.student_id join drives d on d.id=a.drive_id where d.company_id=$1 order by s.name`, [u.company_id]);
    return { drives, apps };
  });
  if (!d) return <PageHeader eyebrow="Recruiter" title="Access pending">The T&amp;P office hasn&rsquo;t approved your access yet.</PageHeader>;

  return (
    <>
      <PageHeader eyebrow={u.title ?? "Recruiter"} title="Your drives">
        Propose a shortlist from applicants&rsquo; verified profiles. The T&amp;P officer reviews it, including a fairness check, before candidates are notified.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          {d.drives.map((dr) => {
            const apps = d.apps.filter((a) => a.drive_id === dr.id);
            const open = apps.filter((a) => a.stage === "applied");
            return (
              <Card key={dr.id} eyebrow={`${fmtDate(dr.first)} · ₹${dr.ctc} LPA · ${dr.status}`} title={dr.title}>
                <p className="mb-2 text-xs text-ink-2">Looking for: {dr.jd_skills.map(skillName).join(", ")}</p>
                {apps.length === 0 ? <Empty>No applications yet.</Empty> : (
                  <form action={proposeShortlist}>
                    <input type="hidden" name="drive" value={dr.id} />
                    <table className="tbl">
                      <thead><tr><th /><th>Candidate</th><th>Matches JD (verified)</th><th>Stage</th></tr></thead>
                      <tbody>
                        {apps.map((a) => {
                          const match = dr.jd_skills.filter((k) => (a.verified ?? []).includes(k));
                          return (
                            <tr key={a.id}>
                              <td>{a.stage === "applied" && <input type="checkbox" name="pick" value={a.student_id} aria-label={`Shortlist ${a.name}`} className="accent-[color:var(--color-accent)]" />}</td>
                              <td>{a.name}<span className="block font-mono text-xs text-ink-2">{a.branch}</span></td>
                              <td className="text-xs">{match.length}/{dr.jd_skills.length}: {match.map(skillName).join(", ") || "none"}</td>
                              <td><Pill tone={a.stage === "offered" ? "good" : a.stage === "rejected" ? "bad" : a.stage === "proposed_shortlist" ? "warn" : "neutral"}>{a.stage === "proposed_shortlist" ? "awaiting officer" : a.stage}</Pill></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {open.length > 0 && <button className="btn btn-primary mt-3">Propose shortlist</button>}
                  </form>
                )}
                {apps.some((a) => a.stage === "interview") && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-accent">Interview feedback</summary>
                    {apps.filter((a) => a.stage === "interview").map((a) => (
                      <form key={a.id} action={giveFeedback} className="mt-2 flex gap-2">
                        <input type="hidden" name="app" value={a.id} />
                        <span className="w-36 shrink-0 text-xs">{a.name}</span>
                        <input name="note" className="input" defaultValue={a.recruiter_note ?? ""} placeholder="Strengths, concerns, decision" aria-label={`Feedback for ${a.name}`} />
                        <button className="btn shrink-0">Save</button>
                      </form>
                    ))}
                  </details>
                )}
              </Card>
            );
          })}
        </div>
        <Card surface title="Share a new requirement">
          <form action={postRequirement} className="space-y-3">
            <Field label="Role title"><input name="title" className="input" placeholder="e.g. Cloud Engineer" required /></Field>
            <Field label="Job description"><textarea name="text" rows={8} className="input" placeholder="Paste the full text" required /></Field>
            <button className="btn w-full">Send to T&amp;P office</button>
          </form>
        </Card>
      </div>
    </>
  );
}
