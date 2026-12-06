import "server-only";
import { one, rows, type Tx } from "../db";
import type { Rule, StudentSnapshot } from "../engine/eligibility";

export interface Drive {
  id: number; company_id: string; company: string; title: string; role: string; ctc: string; status: string;
  rule_set_id: number; rule_name: string; rule_version: number; rules: Rule[]; jd_skills: string[]; batch: number;
  first_event: string | null;
}

export const listDrives = (tx: Tx, where = "true", params: unknown[] = []) => rows<Drive>(tx,
  `select d.*, c.name company, r.name rule_name, r.version rule_version, r.rules,
     (select min(starts_at) from drive_events e where e.drive_id = d.id) first_event
   from drives d join companies c on c.id = d.company_id left join rule_sets r on r.id = d.rule_set_id
   where ${where} order by (select min(starts_at) from drive_events e where e.drive_id = d.id) < now(), first_event`, params);

export async function snapshotFor(tx: Tx, studentId: string): Promise<StudentSnapshot> {
  const s = await one<{ cgpa: string; backlogs: number; branch: string; batch: number }>(tx, "select cgpa, backlogs, branch, batch from students where id=$1", [studentId]);
  if (!s) throw new Error("Student not found");
  const v = await rows<{ skill: string }>(tx, "select skill from student_skills where student_id=$1 and state='verified'", [studentId]);
  const o = await one<{ n: number; best: string | null }>(tx, "select count(*) n, max(offer_ctc) best from applications where student_id=$1 and stage in ('offered','accepted')", [studentId]);
  return { cgpa: Number(s.cgpa), backlogs: s.backlogs, branch: s.branch, batch: s.batch, verifiedSkills: v.map((x) => x.skill), offers: Number(o?.n ?? 0), bestOfferCtc: Number(o?.best ?? 0) };
}
