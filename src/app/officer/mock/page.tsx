import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { APT_TOPICS, type MockReport } from "@/lib/engine/mock";
import { addQuestion, generateInterviewQs, reviewInterviewQ, toggleQuestion } from "@/app/actions/officer";
import { ROLES, ROLE_BY_ID, skillName } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, fmtDate, Field } from "@/components/ui";

export default async function MockSetup({ searchParams }: { searchParams: Promise<{ msg?: string; topic?: string }> }) {
  const { msg, topic } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    counts: await rows<{ kind: string; topic: string; n: number; active: number }>(tx, "select kind, topic, count(*) n, count(*) filter (where active) active from questions group by kind, topic order by kind, topic"),
    qs: topic ? await rows<{ id: number; prompt: string; answer: string; active: boolean }>(tx, "select id, prompt, answer, active from questions where kind='aptitude' and topic=$1 order by id", [topic]) : [],
    iq: await rows<{ id: number; role: string; topic: string; prompt: string; rubric: string[][]; status: string; source: string }>(tx, "select * from interview_questions where status='ai_draft' order by role, topic"),
    approved: await rows<{ role: string; n: number }>(tx, "select role, count(*) n from interview_questions where status='approved' group by role"),
    reports: await rows<{ id: number; name: string; role: string; report: MockReport; completed_at: string }>(tx, "select m.id, s.name, m.role, m.report, m.completed_at from mock_attempts m join students s on s.id=m.student_id where m.stage='done' order by m.completed_at desc limit 40"),
  }));

  return (
    <>
      <PageHeader eyebrow="Mock drive setup" title="Question banks and reports">
        Manage the aptitude and machine-test banks, review AI-drafted interview questions before students see them, and read every student&rsquo;s report.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card eyebrow="Aptitude & machine test" title="Question bank">
          <div className="flex flex-wrap gap-1.5">
            {d.counts.map((c) => (
              <Link key={c.kind + c.topic} href={c.kind === "aptitude" ? `?topic=${encodeURIComponent(c.topic)}` : "#"} className={`rounded-md border px-2 py-1 text-xs ${topic === c.topic ? "border-accent bg-accent-soft" : "border-line"}`}>
                {c.kind === "coding" ? "Coding: " : ""}{c.topic} <span className="font-mono text-ink-2">{c.active}/{c.n}</span>
              </Link>
            ))}
          </div>
          {d.qs.length > 0 && (
            <ul className="mt-3 max-h-64 divide-y divide-line overflow-y-auto text-sm">
              {d.qs.map((q) => (
                <li key={q.id} className="flex items-start justify-between gap-2 py-1.5">
                  <span className={q.active ? "" : "text-ink-2 line-through"}>{q.prompt} <span className="font-mono text-xs text-verified">→ {q.answer}</span></span>
                  <form action={toggleQuestion}><input type="hidden" name="q" value={q.id} /><button className="btn text-xs">{q.active ? "Retire" : "Restore"}</button></form>
                </li>
              ))}
            </ul>
          )}
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-accent">Add an aptitude question</summary>
            <form action={addQuestion} className="mt-2 grid grid-cols-2 gap-2">
              <Field label="Topic" className="col-span-2"><select name="topic" className="input">{APT_TOPICS.map((t) => <option key={t}>{t}</option>)}</select></Field>
              <Field label="Question" className="col-span-2"><textarea name="prompt" className="input" rows={2} required /></Field>
              {[1, 2, 3, 4].map((i) => <Field key={i} label={`Option ${i}`}><input name={`o${i}`} className="input" required /></Field>)}
              <Field label="Correct answer (must match one option exactly)" className="col-span-2"><input name="answer" className="input" required /></Field>
              <button className="btn col-span-2">Add question</button>
            </form>
          </details>
        </Card>

        <Card eyebrow="Human review" title={`AI-drafted interview questions (${d.iq.length})`}
          actions={<form action={generateInterviewQs} className="flex gap-1"><select name="role" className="input text-xs" aria-label="Role">{ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select><button className="btn shrink-0 text-xs">Draft</button></form>}>
          <p className="mb-2 text-xs text-ink-2">Approved per role: {d.approved.map((a) => `${ROLE_BY_ID[a.role]?.name} ${a.n}`).join(" · ")}</p>
          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {d.iq.map((q) => (
              <li key={q.id} className="py-2 text-sm">
                <p className="font-mono text-xs text-ink-2">{ROLE_BY_ID[q.role]?.name} · {skillName(q.topic)} · {q.source}</p>
                <p>{q.prompt}</p>
                <p className="text-xs text-ink-2">Rubric concepts: {q.rubric.map((g) => g[0]).join(", ")}</p>
                <form action={reviewInterviewQ} className="mt-1 flex gap-1.5">
                  <input type="hidden" name="q" value={q.id} />
                  <button name="decision" value="approve" className="btn btn-ok text-xs">Approve</button>
                  <button name="decision" value="reject" className="btn btn-danger text-xs">Reject</button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-5" eyebrow="All student reports" title="Recent mock drives">
        <table className="tbl">
          <thead><tr><th>Student</th><th>Role</th><th>Aptitude</th><th>Machine</th><th>Interview</th><th>Weak areas</th><th>Date</th></tr></thead>
          <tbody>
            {d.reports.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.name}</td>
                <td className="text-xs">{ROLE_BY_ID[r.role]?.name}</td>
                {r.report.rounds.map((x) => <td key={x.name} className="font-mono text-xs">{x.score}/{x.max}</td>)}
                <td className="text-xs">{r.report.weak.map((w) => <Pill key={w.skill} tone="bad">{w.label}</Pill>)}</td>
                <td className="font-mono text-xs">{fmtDate(r.completed_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
