import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { roleGap } from "@/lib/engine/gap";
import type { MockReport } from "@/lib/engine/mock";
import { attest, recordParentalConsent } from "@/app/actions/officer";
import { getEvidence, getSkills, getStudent, isMinor } from "@/lib/services/profile";
import { ROLE_BY_ID, SKILLS, skillName } from "@/lib/taxonomy";
import { Card, Flash, Ladder, PageHeader, Pill, Why, fmtDate, Field } from "@/components/ui";

export default async function StudentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => {
    const s = await getStudent(tx, id);
    if (!s || (u.role === "dept_head" && s.branch !== u.branch)) return null;
    return {
      s, skills: await getSkills(tx, id), ev: await getEvidence(tx, id),
      mocks: await rows<{ id: number; role: string; report: MockReport; completed_at: string }>(tx, "select id, role, report, completed_at from mock_attempts where student_id=$1 and stage='done' order by completed_at desc", [id]),
    };
  });
  if (!d) notFound();
  const states = Object.fromEntries(d.skills.map((k) => [k.skill, k.state]));
  const minor = isMinor(d.s.dob);

  return (
    <>
      <PageHeader eyebrow={`${d.s.roll} · ${d.s.branch} · Batch ${d.s.batch} · Mentor ${d.s.mentor}`} title={d.s.name}>
        Target: {ROLE_BY_ID[d.s.target_role]?.name} · readiness {roleGap(d.s.target_role, states).readiness}% · CGPA {d.s.cgpa} · {d.s.backlogs} backlog(s)
        {minor && <span className="ml-2"><Pill tone="accent">Under 18 · parental consent {d.s.parental_consent ? "verified" : "missing"}</Pill></span>}
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[1.5fr_1fr]">
        <Card eyebrow="Verified skill graph" title="Skills and evidence">
          <ul className="divide-y divide-line">
            {d.skills.map((k) => (
              <li key={k.skill} className="py-2.5">
                <div className="flex items-center justify-between"><span className="font-medium">{skillName(k.skill)}</span><span className="flex items-center gap-3"><span className="font-mono text-xs text-ink-2">{k.confidence}%</span><Ladder state={k.state} /></span></div>
                <Why items={k.reasons} title={`${k.evidence_ids.length} evidence item(s)`} />
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-10">
          <Card surface title="Record a mentor sign-off">
            <p className="mb-3 text-sm text-ink-2">Verifies the skill. Integrity comes from walkthroughs, never AI-detection scores.</p>
            <form action={attest} className="space-y-3">
              <input type="hidden" name="student" value={d.s.id} />
              <Field label="Skill"><select name="skill" className="input">{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name} ({states[s.id] ?? "none"})</option>)}</select></Field>
              <Field label="How it was checked"><select name="method" className="input"><option>Repo walkthrough</option><option>Live modification task</option><option>Lab viva</option></select></Field>
              <button className="btn btn-ok w-full">Record sign-off</button>
            </form>
          </Card>
          {minor && !d.s.parental_consent && u.role === "officer" && (
            <Card surface title="Record parental consent" eyebrow="Student is under 18">
              <form action={recordParentalConsent} className="space-y-2">
                <input type="hidden" name="student" value={d.s.id} />
                <Field label="Guardian and how consent was verified"><input name="guardian" className="input" placeholder="e.g. A. Patil, signed form + OTP" required /></Field>
                <button className="btn w-full">Record verified consent</button>
              </form>
            </Card>
          )}
          <Card eyebrow="Mock drive reports" title={`${d.mocks.length} attempt(s)`}>
            <ul className="space-y-2 text-sm">
              {d.mocks.map((m) => <li key={m.id}><span className="font-mono text-xs text-ink-2">{fmtDate(m.completed_at)} · {ROLE_BY_ID[m.role]?.name}</span><p>{m.report.rounds.map((r) => `${r.name} ${r.score}/${r.max}`).join(" · ")}</p><p className="text-ink-2">{m.report.summary}</p></li>)}
            </ul>
          </Card>
          <Card eyebrow="Evidence trail" title={`${d.ev.length} items`}>
            <ul className="space-y-1 text-xs">{d.ev.map((e) => <li key={e.id} className="flex justify-between gap-2"><span>{e.title} <span className="text-ink-2">({e.source})</span></span><span className="font-mono text-ink-2">{fmtDate(e.observed_at)}</span></li>)}</ul>
          </Card>
        </div>
      </div>
    </>
  );
}
