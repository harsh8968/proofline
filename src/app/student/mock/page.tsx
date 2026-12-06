import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import type { MockReport } from "@/lib/engine/mock";
import { startMock } from "@/app/actions/student";
import { getStudent } from "@/lib/services/profile";
import { ROLES, ROLE_BY_ID } from "@/lib/taxonomy";
import { Card, Empty, Flash, PageHeader, fmtDate } from "@/components/ui";

export default async function MockHome({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    s: (await getStudent(tx, sid))!,
    attempts: await rows<{ id: number; role: string; stage: string; report: MockReport | null; created_at: string }>(tx, "select id, role, stage, report, created_at from mock_attempts where student_id=$1 order by created_at desc", [sid]),
  }));
  return (
    <>
      <PageHeader eyebrow="Mock drive" title="Practise the real thing, three rounds">
        Aptitude (30 questions, a different set for every student), a machine test (2 coding problems, 10 marks each, run in a sandbox) and an interview for your chosen role.
        Your report shows where you lost marks and builds your learning path.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card eyebrow="New attempt" title="Pick a target role">
          <form action={startMock} className="space-y-3">
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Role</legend>
              {ROLES.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                  <input type="radio" name="role" value={r.id} defaultChecked={r.id === d.s.target_role} className="accent-[color:var(--color-accent)]" /> {r.name}
                </label>
              ))}
            </fieldset>
            <button className="btn btn-primary w-full">Start mock drive</button>
          </form>
        </Card>
        <Card eyebrow="History" title="Your attempts">
          {d.attempts.length ? (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Role</th><th>Aptitude</th><th>Machine</th><th>Interview</th><th /></tr></thead>
              <tbody>
                {d.attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono text-xs">{fmtDate(a.created_at)}</td>
                    <td>{ROLE_BY_ID[a.role]?.name}</td>
                    {a.report ? a.report.rounds.map((r) => <td key={r.name} className="font-mono">{r.score}/{r.max}</td>) : <td colSpan={3} className="text-xs text-ink-2">In progress: {a.stage}</td>}
                    <td><Link className="text-sm text-accent underline" href={`/student/mock/${a.id}`}>{a.report ? "Report" : "Continue"}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No attempts yet. Your first report becomes the baseline for your learning path.</Empty>}
        </Card>
      </div>
    </>
  );
}
