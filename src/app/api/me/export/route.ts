import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";

// DPDP right of access: everything held about the signed-in student, in one file.
export async function GET() {
  const u = await currentUser();
  if (!u || u.role !== "student" || !u.tenant_id || !u.student_id) return NextResponse.json({ error: "Sign in as a student" }, { status: 401 });
  const sid = u.student_id, tid = u.tenant_id;
  const data = await withTenant(tid, async (tx) => {
    const q = (sql: string) => rows(tx, sql, [sid]);
    const out = {
      exportedAt: new Date().toISOString(),
      student: (await q("select * from students where id=$1"))[0],
      consents: await q("select purpose, granted, notice_version, changed_at from consents where student_id=$1"),
      evidence: await q("select * from evidence where student_id=$1"),
      skills: await q("select * from student_skills where student_id=$1"),
      eligibilityDecisions: await q("select * from eligibility_decisions where student_id=$1"),
      applications: await q("select * from applications where student_id=$1"),
      mockAttempts: await q("select id, role, report, created_at from mock_attempts where student_id=$1"),
      learningPaths: await q("select * from learning_paths where student_id=$1"),
      appeals: await q("select * from appeals where student_id=$1"),
      riskFlags: await q("select status, probability, factors, created_at from risk_flags where student_id=$1 and status <> 'proposed'"),
    };
    await audit(tx, tid, `student:${u.id}`, "data.exported", "student", sid);
    return out;
  });
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="my-data-${sid}.json"` } });
}
