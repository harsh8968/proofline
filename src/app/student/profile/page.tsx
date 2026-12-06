import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/lib/db";
import { addEvidence, claimSkill, linkGithub, linkLeetcode } from "@/app/actions/student";
import { consentOf, getEvidence, getSkills, getStudent, isMinor } from "@/lib/services/profile";
import { SKILLS, skillName } from "@/lib/taxonomy";
import { Card, Flash, Ladder, Meter, PageHeader, Pill, Why, fmtDate } from "@/components/ui";

const TYPE_LABEL: Record<string, string> = { repo: "Repository", leetcode: "Coding record", assessment: "Assessment", mentor_attestation: "Mentor sign-off", certificate: "Certificate", project: "Project", lab: "Lab work", competition: "Competition" };

export default async function Profile({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    s: (await getStudent(tx, sid))!, skills: await getSkills(tx, sid), evidence: await getEvidence(tx, sid),
    gh: await consentOf(tx, sid, "github_ingest"), lc: await consentOf(tx, sid, "leetcode_ingest"),
  }));
  const evById = new Map(d.evidence.map((e) => [e.id, e]));
  const minorBlocked = isMinor(d.s.dob) && !d.s.parental_consent;

  return (
    <>
      <PageHeader eyebrow="Skill profile" title="Your verified skill profile"
        actions={<Link href="/student/resume" className="btn btn-primary">Generate resume</Link>}>
        Built from your evidence, not from a PDF. Each skill shows its state, the proof behind it and when it needs re-verifying.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card eyebrow={`${d.skills.length} skills · ${d.evidence.length} evidence items`} title="Skills and their proof">
          <ul className="divide-y divide-line">
            {d.skills.map((k) => (
              <li key={k.skill} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{skillName(k.skill)}</span>
                  <Ladder state={k.state} />
                </div>
                <div className="mt-1.5 grid items-center gap-x-4 gap-y-1 text-xs text-ink-2 sm:grid-cols-[180px_1fr]">
                  <span>Confidence</span><Meter value={k.confidence} tone="var(--color-ink-2)" />
                  {k.expires_at && <><span>{k.state === "expired" ? "Expired on" : "Re-verify by"}</span><span className="font-mono">{fmtDate(k.expires_at)}</span></>}
                </div>
                {k.evidence_ids.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {k.evidence_ids.map((id) => evById.get(id)).filter(Boolean).map((e) => (
                      <span key={e!.id} className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[11px]" title={e!.source}>
                        {TYPE_LABEL[e!.type]}: {e!.url ? <a className="underline" href={e!.url} target="_blank" rel="noreferrer">{e!.title}</a> : e!.title}
                      </span>
                    ))}
                  </div>
                )}
                <Why items={k.reasons} title="Why this state?" />
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card eyebrow="Read-only, revocable" title="Connect your accounts">
            {minorBlocked && <p className="mb-3 rounded-md bg-violet-soft px-3 py-2 text-xs text-ink">You&rsquo;re under 18. A parent or guardian must give verified consent (recorded by the T&amp;P office) before we read any account.</p>}
            <form action={linkGithub} className="flex gap-2">
              <label className="sr-only" htmlFor="gh">GitHub username</label>
              <input id="gh" name="username" className="input" placeholder="GitHub username" defaultValue={d.s.github ?? ""} required />
              <button className="btn btn-primary shrink-0" disabled={!d.gh || minorBlocked}>{d.s.github ? "Re-sync" : "Link GitHub"}</button>
            </form>
            <form action={linkLeetcode} className="mt-2 flex gap-2">
              <label className="sr-only" htmlFor="lc">LeetCode username</label>
              <input id="lc" name="username" className="input" placeholder="LeetCode username" defaultValue={d.s.leetcode ?? ""} required />
              <button className="btn shrink-0" disabled={!d.lc || minorBlocked}>Sync LeetCode</button>
            </form>
            <p className="mt-2 text-xs text-ink-2">
              We read public repos, languages and your commit history only, with no write access. {!d.gh || !d.lc ? <Link className="text-violet underline" href="/student/privacy">Turn sources on in Privacy &amp; consent.</Link> : "Withdraw anytime in Privacy & consent; the data is deleted."}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Pill tone={d.gh ? "good" : "neutral"}>GitHub {d.gh ? "allowed" : "off"}</Pill>
              <Pill tone={d.lc ? "good" : "neutral"}>LeetCode {d.lc ? "allowed" : "off"}</Pill>
            </div>
          </Card>

          <Card eyebrow="No repo? No problem" title="Add other evidence">
            <form action={addEvidence} className="space-y-2">
              <select name="type" className="input" aria-label="Evidence type" defaultValue="certificate">
                <option value="certificate">Certificate</option><option value="lab">Lab work</option><option value="competition">Competition / hackathon</option><option value="project">Project (no repo)</option>
              </select>
              <input name="title" className="input" placeholder="Title, e.g. IoT lab final project" required />
              <select name="skill" className="input" aria-label="Skill shown">{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <div className="flex gap-2">
                <input name="url" className="input" placeholder="https:// link (optional)" />
                <input name="date" type="date" className="input w-40" aria-label="Date" />
              </div>
              <button className="btn w-full">Add evidence</button>
            </form>
          </Card>

          <Card eyebrow="Claim" title="List a skill">
            <form action={claimSkill} className="flex gap-2">
              <select name="skill" className="input" aria-label="Skill to claim">{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <button className="btn shrink-0">Claim</button>
            </form>
            <p className="mt-2 text-xs text-ink-2">A claimed skill stays &ldquo;Claimed&rdquo; until evidence backs it.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
