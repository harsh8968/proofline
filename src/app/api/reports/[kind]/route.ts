import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";

// CSV opens directly in Excel. Cells starting with = + - @ are prefixed to block formula injection.
function csv(data: Record<string, unknown>[]): string {
  if (!data.length) return "";
  const cols = Object.keys(data[0]);
  const cell = (v: unknown) => {
    let s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(","), ...data.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}

const QUERIES: Record<string, string> = {
  students: `select s.roll, s.name, s.branch, s.cgpa, s.backlogs, s.target_role,
      count(k.*) filter (where k.state='verified') verified_skills, count(k.*) filter (where k.state='expired') expired_skills,
      (select max(a.stage) from applications a where a.student_id=s.id and a.stage in ('offered','accepted')) offer
    from students s left join student_skills k on k.student_id=s.id where s.batch=2027 group by s.id order by s.roll`,
  mock: `select s.roll, s.name, s.branch, m.role, m.report->'rounds'->0->>'score' aptitude, m.report->'rounds'->1->>'score' machine_test,
      m.report->'rounds'->2->>'score' interview, m.report->>'totalPct' total_pct, m.report->>'summary' summary, m.completed_at
    from mock_attempts m join students s on s.id=m.student_id where m.stage='done' order by m.completed_at desc`,
  accreditation: `select coalesce(branch,'All') branch, count(*) graduates, count(*) filter (where outcome='placed') placed,
      count(*) filter (where outcome='higher_studies') higher_studies, count(*) filter (where outcome='entrepreneur') entrepreneurs,
      percentile_cont(0.5) within group (order by outcome_ctc) median_ctc_lpa, max(outcome_ctc) highest_ctc_lpa
    from students where batch=2026 group by rollup(branch) order by branch nulls last`,
};

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const u = await currentUser();
  if (!u || !["officer", "dept_head"].includes(u.role) || !u.tenant_id) return NextResponse.json({ error: "Officer access required" }, { status: 401 });
  const sql = QUERIES[kind];
  if (!sql) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  const tid = u.tenant_id;
  const data = await withTenant(tid, async (tx) => {
    const r = await rows<Record<string, unknown>>(tx, sql);
    await audit(tx, tid, `${u.role}:${u.id}`, "report.exported", "report", kind, { rows: r.length });
    return u.role === "dept_head" && "branch" in (r[0] ?? {}) ? r.filter((x) => x.branch === u.branch || x.branch === "All") : r;
  });
  return new NextResponse(csv(data), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${tid}-${kind}.csv"` } });
}
