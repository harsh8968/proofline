import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { one, rows, withTenant } from "@/lib/db";
import { roleGap } from "@/lib/engine/gap";
import type { PathItem } from "@/lib/engine/learning";
import type { MockReport } from "@/lib/engine/mock";
import { getSkills, getStudent, isMinor } from "@/lib/services/profile";
import { ROLE_BY_ID, skillName } from "@/lib/taxonomy";
import { Card, Ladder, Meter, PageHeader, Pill, Stat, fmtDate } from "@/components/ui";

export default async function StudentHome() {
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => {
    const s = (await getStudent(tx, sid))!;
    const skills = await getSkills(tx, sid);
    const mock = await one<{ id: number; role: string; report: MockReport; completed_at: string }>(tx, "select id, role, report, completed_at from mock_attempts where student_id=$1 and stage='done' order by completed_at desc limit 1", [sid]);
    const path = await one<{ items: PathItem[] }>(tx, "select items from learning_paths where student_id=$1 order by created_at desc limit 1", [sid]);
    const flag = await one<{ mentor: string | null }>(tx, "select mentor from risk_flags where student_id=$1 and status='confirmed' order by created_at desc limit 1", [sid]);
    const drives = await rows<{ id: number; title: string; company: string; starts: string }>(tx,
      "select d.id, d.title, c.name company, min(e.starts_at) starts from drives d join companies c on c.id=d.company_id join drive_events e on e.drive_id=d.id where d.status in ('scheduled','open') and d.batch=$1 group by d.id, c.name order by starts limit 3", [s.batch]);
    return { s, skills, mock, path, flag, drives };
  });
  const states = Object.fromEntries(d.skills.map((k) => [k.skill, k.state]));
  const gap = roleGap(d.s.target_role, states);
  const count = (st: string) => d.skills.filter((k) => k.state === st).length;
  const nextTasks = d.path?.items.filter((i) => i.status === "todo").slice(0, 3) ?? [];
  const role = ROLE_BY_ID[d.s.target_role];

  return (
    <>
      <PageHeader eyebrow={`${d.s.branch} · Batch ${d.s.batch} · Roll ${d.s.roll}`} title={`Hi ${d.s.name.split(" ")[0]}, here's where you stand`}>
        Target role: <strong className="text-ink">{role?.name ?? "not set"}</strong>. Only verified skills count toward readiness.
        {isMinor(d.s.dob) && <span className="ml-2"><Pill tone="violet">Under 18: no behavioural tracking</Pill></span>}
      </PageHeader>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Readiness · ${role?.name ?? "—"}`} value={gap.readiness} unit="%" tone={gap.readiness >= 70 ? "good" : gap.readiness >= 45 ? "warn" : "bad"} note="Weighted by required skills" />
        <Stat label="Verified skills" value={count("verified")} note={`${count("evidence_linked")} evidence-linked · ${count("claimed")} claimed`} />
        <Stat label="Expired" value={count("expired")} tone={count("expired") ? "bad" : undefined} note="Need fresh evidence" />
        <Stat label="Last mock drive" value={d.mock ? d.mock.report.totalPct : "—"} unit={d.mock ? "%" : undefined} note={d.mock ? fmtDate(d.mock.completed_at) : "Not taken yet"} />
      </div>

      {d.flag && (
        <p className="mt-4 rounded-lg border border-violet/30 bg-violet-soft px-4 py-3 text-sm text-ink">
          Your T&amp;P officer has assigned <strong>{d.flag.mentor}</strong> as your placement mentor. They&rsquo;ll help you work through your learning path before drive season.
        </p>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card eyebrow="Role gap" title={`What ${role?.name ?? "your role"} needs`} actions={<Link className="btn" href="/student/targets">Compare companies</Link>}>
          <ul className="divide-y divide-line">
            {gap.items.map((i) => (
              <li key={i.skill} className="flex items-center justify-between gap-3 py-2">
                <span className="text-sm">{skillName(i.skill)} {i.weight >= 1 ? <span className="text-xs text-ink-2">core</span> : null}</span>
                <Ladder state={i.state} />
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card eyebrow="Learning path" title="Next up" actions={<Link className="btn" href="/student/path">Open path</Link>}>
            {nextTasks.length ? (
              <ul className="space-y-2">{nextTasks.map((t) => <li key={t.id} className="text-sm"><span className="font-medium">{t.title}</span><span className="block text-xs text-ink-2">{t.proof}</span></li>)}</ul>
            ) : <p className="text-sm text-ink-2">{d.path ? "All tasks done. Retake the mock drive to measure your progress." : "Take a mock drive to get a personal learning path."}</p>}
            {d.mock && <div className="mt-3 border-t border-line pt-3 text-sm"><span className="eyebrow">Last report</span><p className="mt-1 font-medium">{d.mock.report.summary}</p></div>}
          </Card>
          <Card eyebrow="Upcoming" title="Drives for your batch" actions={<Link className="btn" href="/student/drives">Check eligibility</Link>}>
            <ul className="space-y-2">{d.drives.map((x) => <li key={x.id} className="flex justify-between text-sm"><span>{x.company} · {x.title}</span><span className="font-mono text-xs text-ink-2">{fmtDate(x.starts)}</span></li>)}</ul>
          </Card>
        </div>
      </div>
      <div className="mt-5"><Meter value={gap.readiness} /></div>
    </>
  );
}
