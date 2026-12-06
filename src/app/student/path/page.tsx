import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { one, withTenant } from "@/lib/db";
import type { PathItem } from "@/lib/engine/learning";
import { updatePathItem } from "@/app/actions/student";
import { skillStates } from "@/lib/services/profile";
import { ROLE_BY_ID, skillName } from "@/lib/taxonomy";
import { Card, Empty, Flash, Ladder, Meter, PageHeader, Pill } from "@/components/ui";

export default async function Path({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    p: await one<{ id: number; role: string; items: PathItem[]; basis: { report?: string }; created_at: string }>(tx, "select * from learning_paths where student_id=$1 order by created_at desc limit 1", [sid]),
    states: await skillStates(tx, sid),
  }));
  if (!d.p) return (<><PageHeader eyebrow="Learning path" title="No path yet" /><Empty>Take a <Link className="text-violet underline" href="/student/mock">mock drive</Link> first. Your path is built from its report and your role gaps.</Empty></>);
  const done = d.p.items.filter((i) => i.status !== "todo").length;
  const skills = [...new Set(d.p.items.map((i) => i.skill))];

  return (
    <>
      <PageHeader eyebrow={`Learning path · ${ROLE_BY_ID[d.p.role]?.name}`} title="Close the gaps with new proof">
        Built from: <strong className="text-ink">{d.p.basis.report}</strong> Each project produces evidence that can verify the skill. Completing a course alone does not.
      </PageHeader>
      <Flash msg={msg} />
      <div className="mb-5 max-w-md"><Meter value={Math.round((done / d.p.items.length) * 100)} tone="var(--color-violet)" /></div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-3">
          {d.p.items.map((it) => (
            <div key={it.id} className={`card p-4 ${it.status !== "todo" ? "opacity-75" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-2">{it.kind} · {skillName(it.skill)}</p>
                  <p className="font-medium">{it.title}</p>
                </div>
                <Pill tone={it.status === "done" ? "good" : it.status === "submitted" ? "violet" : "neutral"}>{it.status === "todo" ? "To do" : it.status === "submitted" ? "Awaiting mentor" : "Done"}</Pill>
              </div>
              <p className="mt-1 text-sm text-ink-2">{it.detail}</p>
              <p className="mt-1 text-xs"><span className="text-ink-2">Produces:</span> {it.proof}</p>
              {it.status === "todo" && (
                it.kind === "retake" ? <Link href="/student/mock" className="btn mt-2">Retake mock drive</Link> : (
                  <form action={updatePathItem} className="mt-2 flex gap-2">
                    <input type="hidden" name="path" value={d.p!.id} /><input type="hidden" name="item" value={it.id} />
                    {it.kind === "project" && <input name="submission" className="input" placeholder="https://github.com/you/repo" aria-label="Repo link" required />}
                    <button className="btn shrink-0">{it.kind === "project" ? "Submit for review" : "Mark done"}</button>
                  </form>
                )
              )}
              {it.submission && <p className="mt-1 font-mono text-xs text-ink-2">{it.submission}</p>}
            </div>
          ))}
        </div>
        <Card eyebrow="Skills this path targets" title="Current state">
          <ul className="divide-y divide-line">{skills.map((s) => <li key={s} className="flex items-center justify-between py-2 text-sm"><span>{skillName(s)}</span><Ladder state={d.states[s] ?? "missing"} /></li>)}</ul>
        </Card>
      </div>
    </>
  );
}
