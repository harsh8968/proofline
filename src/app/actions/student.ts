"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { actorOf, requireRole } from "@/lib/auth";
import { one, rows, withTenant, type Tx } from "@/lib/db";
import { roleGap } from "@/lib/engine/gap";
import { buildPath, type PathItem } from "@/lib/engine/learning";
import { buildReport, CODING_BANK, pickAptitudeSet, pickCodingSet, scoreAnswer } from "@/lib/engine/mock";
import { evaluate } from "@/lib/engine/eligibility";
import { runTests } from "@/lib/sandbox";
import { ingestGithub, ingestLeetcode, type NewEvidence } from "@/lib/services/ingest";
import { consentOf, getStudent, isMinor, recompute, skillStates } from "@/lib/services/profile";
import { snapshotFor } from "@/lib/services/drives";
import { ROLE_BY_ID, SKILL_BY_ID } from "@/lib/taxonomy";

async function me() {
  const u = await requireRole("student");
  if (!u.student_id) redirect("/");
  return { u, sid: u.student_id, tid: u.tenant_id, actor: actorOf(u) };
}
const back = (path: string, msg: string): never => redirect(`${path}?msg=${encodeURIComponent(msg)}`);
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

async function insertEvidence(tx: Tx, tid: string, sid: string, e: NewEvidence | (Omit<NewEvidence, "type" | "url"> & { type: string; url: string | null })) {
  await tx.query("insert into evidence (tenant_id, student_id, type, source, title, url, details, skills, observed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [tid, sid, e.type, e.source, e.title, e.url, JSON.stringify(e.details), JSON.stringify(e.skills), e.observed_at]);
}

export async function claimSkill(form: FormData) {
  const { sid, tid, actor } = await me();
  const skill = String(form.get("skill"));
  if (!SKILL_BY_ID[skill]) back("/student/profile", "!Pick a skill from the list");
  await withTenant(tid, async (tx) => {
    await tx.query("update students set claims = (select jsonb_agg(distinct x) from jsonb_array_elements(claims || $2::jsonb) x) where id=$1", [sid, JSON.stringify([skill])]);
    await audit(tx, tid, actor, "profile.claim_added", "student", sid, { skill });
    await recompute(tx, tid, sid, "profiling-agent");
  });
  back("/student/profile", `Added ${SKILL_BY_ID[skill].name} as Claimed. Add evidence to move it up the ladder.`);
}

export async function addEvidence(form: FormData) {
  const { sid, tid, actor } = await me();
  const type = String(form.get("type"));
  const title = String(form.get("title") ?? "").trim().slice(0, 140);
  const url = String(form.get("url") ?? "").trim();
  const skill = String(form.get("skill"));
  const date = String(form.get("date") ?? "");
  if (!["certificate", "lab", "competition", "project"].includes(type)) back("/student/profile", "!Choose an evidence type");
  if (title.length < 3) back("/student/profile", "!Give the evidence a title");
  if (!SKILL_BY_ID[skill]) back("/student/profile", "!Choose the skill this evidence shows");
  if (url && !/^https:\/\/[^\s]+$/.test(url)) back("/student/profile", "!Links must start with https://");
  const at = date && !isNaN(Date.parse(date)) && Date.parse(date) <= Date.now() ? new Date(date).toISOString() : new Date().toISOString();
  await withTenant(tid, async (tx) => {
    await insertEvidence(tx, tid, sid, { type, source: "Submitted by student", title, url: url || null, details: {}, skills: [{ skill, strength: 0.6 }], observed_at: at });
    await audit(tx, tid, actor, "evidence.submitted", "student", sid, { type, title, skill });
    await recompute(tx, tid, sid, "profiling-agent");
  });
  back("/student/profile", `Added "${title}". It links to ${SKILL_BY_ID[skill].name}; a mentor sign-off or test score will verify it.`);
}

async function guardIngest(tx: Tx, sid: string, purpose: string): Promise<string | null> {
  const s = await getStudent(tx, sid);
  if (s && isMinor(s.dob) && !s.parental_consent) return "You're under 18, so a parent or guardian must consent before we read your accounts. Ask your T&P office to record it.";
  if (!(await consentOf(tx, sid, purpose))) return "Turn on this data source in Privacy & consent first.";
  return null;
}

export async function linkGithub(form: FormData) {
  const { sid, tid, actor } = await me();
  const username = String(form.get("username") ?? "").trim();
  const blocked = await withTenant(tid, (tx) => guardIngest(tx, sid, "github_ingest"));
  if (blocked) back("/student/profile", `!${blocked}`);
  let ev: NewEvidence[] = [];
  try { ev = await ingestGithub(username); } catch (e) { back("/student/profile", `!${errMsg(e)}`); }
  const res = await withTenant(tid, async (tx) => {
    await tx.query("update students set github=$2 where id=$1", [sid, username]);
    await tx.query("delete from evidence where student_id=$1 and source='GitHub'", [sid]);
    for (const e of ev) await insertEvidence(tx, tid, sid, e);
    await audit(tx, tid, "ingestion-agent", "evidence.ingested", "student", sid, { source: "GitHub", username, repos: ev.length, scope: "public, read-only", by: actor });
    return recompute(tx, tid, sid, "profiling-agent");
  });
  back("/student/profile", `Read ${ev.length} public repos from GitHub (read-only). ${res.changed} skill state(s) changed.`);
}

export async function linkLeetcode(form: FormData) {
  const { sid, tid, actor } = await me();
  const username = String(form.get("username") ?? "").trim();
  const blocked = await withTenant(tid, (tx) => guardIngest(tx, sid, "leetcode_ingest"));
  if (blocked) back("/student/profile", `!${blocked}`);
  let ev: NewEvidence | null = null;
  try { ev = await ingestLeetcode(username); } catch (e) { back("/student/profile", `!${errMsg(e)}`); }
  await withTenant(tid, async (tx) => {
    await tx.query("update students set leetcode=$2 where id=$1", [sid, username]);
    await tx.query("delete from evidence where student_id=$1 and type='leetcode'", [sid]);
    await insertEvidence(tx, tid, sid, ev!);
    await audit(tx, tid, "ingestion-agent", "evidence.ingested", "student", sid, { source: "LeetCode", username, by: actor });
    await recompute(tx, tid, sid, "profiling-agent");
  });
  back("/student/profile", `Synced LeetCode: ${String(ev!.details.solved)} problems solved.`);
}

export async function setConsent(form: FormData) {
  const { sid, tid, actor } = await me();
  const purpose = String(form.get("purpose"));
  const granted = form.get("granted") === "true";
  if (!["github_ingest", "leetcode_ingest", "recruiter_visibility", "analytics"].includes(purpose)) back("/student/privacy", "!Unknown purpose");
  let deleted = 0;
  await withTenant(tid, async (tx) => {
    await tx.query("insert into consents (tenant_id, student_id, purpose, granted, changed_at) values ($1,$2,$3,$4,now()) on conflict (student_id, purpose) do update set granted=$4, changed_at=now()", [tid, sid, purpose, granted]);
    if (!granted && (purpose === "github_ingest" || purpose === "leetcode_ingest")) {
      // Purpose limitation: withdrawing consent deletes the data collected under it.
      const r = await rows<{ id: number }>(tx, purpose === "github_ingest"
        ? "delete from evidence where student_id=$1 and source like 'GitHub%' returning id"
        : "delete from evidence where student_id=$1 and type='leetcode' returning id", [sid]);
      deleted = r.length;
      if (purpose === "github_ingest") await tx.query("update students set github=null where id=$1", [sid]);
      await recompute(tx, tid, sid, "profiling-agent");
    }
    await audit(tx, tid, actor, granted ? "consent.granted" : "consent.withdrawn", "student", sid, { purpose, evidenceDeleted: deleted });
  });
  back("/student/privacy", granted ? "Consent recorded." : `Consent withdrawn.${deleted ? ` Deleted ${deleted} evidence item(s) collected under it and recomputed your profile.` : ""}`);
}

export async function requestData(form: FormData) {
  const { sid, tid, actor } = await me();
  const kind = String(form.get("kind"));
  if (!["erasure", "correction"].includes(kind)) back("/student/privacy", "!Unknown request");
  await withTenant(tid, async (tx) => {
    await tx.query("insert into data_requests (tenant_id, student_id, kind) values ($1,$2,$3)", [tid, sid, kind]);
    await audit(tx, tid, actor, `data_request.${kind}`, "student", sid);
  });
  back("/student/privacy", `Your ${kind} request was sent to the T&P office. They must respond within the DPDP timeline.`);
}

export async function setTargetRole(form: FormData) {
  const { sid, tid, actor } = await me();
  const role = String(form.get("role"));
  if (!ROLE_BY_ID[role]) back("/student/targets", "!Unknown role");
  await withTenant(tid, async (tx) => {
    await tx.query("update students set target_role=$2 where id=$1", [sid, role]);
    await audit(tx, tid, actor, "profile.target_role", "student", sid, { role });
  });
  back(String(form.get("back") ?? "/student/targets"), `Target role set to ${ROLE_BY_ID[role].name}.`);
}

// ---------------- Mock drive ----------------
export async function startMock(form: FormData) {
  const { sid, tid } = await me();
  const role = String(form.get("role"));
  if (!ROLE_BY_ID[role]) back("/student/mock", "!Pick a role");
  const id = await withTenant(tid, async (tx) => {
    const n = Number((await one<{ n: number }>(tx, "select count(*) n from mock_attempts where student_id=$1", [sid]))?.n ?? 0);
    const bank = await rows<{ id: number; topic: string }>(tx, "select id, topic from questions where kind='aptitude' and active");
    if (bank.length < 30) throw new Error("Question bank has fewer than 30 active aptitude questions");
    const seed = `${sid}-${n + 1}-${Date.now()}`;
    const apt = pickAptitudeSet(bank, seed).map((q) => q.id);
    const coding = pickCodingSet(seed);
    const qs = await rows<{ id: number }>(tx, "select id from interview_questions where role=$1 and status='approved' order by random() limit 5", [role]);
    const r = await one<{ id: number }>(tx, "insert into mock_attempts (tenant_id, student_id, role, stage, aptitude, coding, interview) values ($1,$2,$3,'aptitude',$4,$5,$6) returning id",
      [tid, sid, role, JSON.stringify({ ids: apt }), JSON.stringify({ problems: coding }), JSON.stringify({ ids: qs.map((q) => q.id) })]);
    return r!.id;
  });
  redirect(`/student/mock/${id}`);
}

async function attemptFor(tx: Tx, sid: string, id: number) {
  const a = await one<{ id: number; stage: string; role: string; aptitude: Record<string, unknown>; coding: Record<string, unknown>; interview: Record<string, unknown> }>(tx,
    "select * from mock_attempts where id=$1 and student_id=$2", [id, sid]);
  if (!a) throw new Error("Attempt not found");
  return a;
}

export async function submitAptitude(form: FormData) {
  const { sid, tid } = await me();
  const id = Number(form.get("attempt"));
  await withTenant(tid, async (tx) => {
    const a = await attemptFor(tx, sid, id);
    if (a.stage !== "aptitude") return;
    const ids = a.aptitude.ids as number[];
    const qs = await rows<{ id: number; topic: string; answer: string }>(tx, "select id, topic, answer from questions where id = any($1)", [ids]);
    const byId = new Map(qs.map((q) => [q.id, q]));
    const graded = ids.map((qid) => ({ id: qid, topic: byId.get(qid)!.topic, chosen: String(form.get(`q${qid}`) ?? ""), correct: String(form.get(`q${qid}`) ?? "") === byId.get(qid)!.answer }));
    await tx.query("update mock_attempts set stage='coding', aptitude=$2 where id=$1", [id, JSON.stringify({ ids, graded, correct: graded.filter((g) => g.correct).length })]);
  });
  redirect(`/student/mock/${id}`);
}

export async function submitCoding(form: FormData) {
  const { sid, tid } = await me();
  const id = Number(form.get("attempt"));
  const a = await withTenant(tid, (tx) => attemptFor(tx, sid, id));
  if (a.stage !== "coding") redirect(`/student/mock/${id}`);
  const problems = a.coding.problems as number[];
  const results: { title: string; topic: string; passed: number; total: number; error?: string; code: string }[] = [];
  for (const [i, pi] of problems.entries()) {
    const p = CODING_BANK[pi];
    const code = String(form.get(`code${i}`) ?? "");
    const run = await runTests(code, p.tests);
    results.push({ title: p.title, topic: p.topic, passed: run.passed, total: run.total, error: run.error, code: code.slice(0, 20_000) });
  }
  await withTenant(tid, (tx) => tx.query("update mock_attempts set stage='interview', coding=$2 where id=$1", [id, JSON.stringify({ problems, results })]));
  redirect(`/student/mock/${id}`);
}

export async function submitInterview(form: FormData) {
  const { sid, tid, actor } = await me();
  const id = Number(form.get("attempt"));
  await withTenant(tid, async (tx) => {
    const a = await attemptFor(tx, sid, id);
    if (a.stage !== "interview") return;
    const qs = await rows<{ id: number; topic: string; prompt: string; rubric: string[][] }>(tx, "select * from interview_questions where id = any($1)", [a.interview.ids as number[]]);
    const answers = qs.map((q) => {
      const text = String(form.get(`a${q.id}`) ?? "").slice(0, 4000);
      return { id: q.id, topic: q.topic, prompt: q.prompt, answer: text, ...scoreAnswer(text, q.rubric) };
    });
    const graded = (a.aptitude.graded as { topic: string; correct: boolean }[]) ?? [];
    const coding = (a.coding.results as { title: string; topic: string; passed: number; total: number }[]) ?? [];
    const report = buildReport({ aptitude: graded, coding, interview: answers });
    await tx.query("update mock_attempts set stage='done', interview=$2, report=$3, completed_at=now() where id=$1", [id, JSON.stringify({ ids: a.interview.ids, answers }), JSON.stringify(report)]);

    // Mock results become assessment evidence. A pass verifies; a low score only records the attempt.
    const role = ROLE_BY_ID[a.role];
    const pct = (s: number, m: number) => Math.round((s / Math.max(1, m)) * 100);
    const aptPct = pct(report.rounds[0].score, 30), codePct = pct(report.rounds[1].score, 20);
    const ev = [
      { title: `Mock drive aptitude (${role.name})`, skills: [{ skill: "aptitude", strength: 0.8 }], scorePct: aptPct },
      { title: `Mock drive machine test (${role.name})`, skills: [{ skill: "dsa", strength: 0.8 }, { skill: "javascript", strength: 0.5 }], scorePct: codePct },
      ...[...new Set(answers.map((x) => x.topic))].map((topic) => {
        const xs = answers.filter((x) => x.topic === topic);
        return { title: `Mock interview: ${SKILL_BY_ID[topic]?.name ?? topic}`, skills: [{ skill: topic, strength: 0.7 }], scorePct: pct(xs.reduce((s, x) => s + x.score, 0), xs.length * 4) };
      }),
    ];
    for (const e of ev) await insertEvidence(tx, tid, sid, { type: "assessment", source: "Mock drive", title: e.title, url: null, details: { scorePct: e.scorePct, attempt: id }, skills: e.skills, observed_at: new Date().toISOString() });
    await audit(tx, tid, actor, "mock.completed", "mock_attempt", id, { role: a.role, rounds: report.rounds, weak: report.weak.map((w) => w.skill) });
    await recompute(tx, tid, sid, "profiling-agent");
    const gaps = roleGap(a.role, await skillStates(tx, sid)).gaps.slice(0, 2);
    const items = buildPath(role.name, report.weak, gaps);
    await tx.query("insert into learning_paths (tenant_id, student_id, role, items, basis) values ($1,$2,$3,$4,$5)", [tid, sid, a.role, JSON.stringify(items), JSON.stringify({ report: report.summary, attempt: id })]);
    await tx.query("insert into agent_actions (tenant_id, agent, kind, summary, payload, status) values ($1,'gap-bridging-agent','path.generate',$2,$3,'auto_applied')",
      [tid, `Built a ${items.length}-task learning path from mock drive #${id}`, JSON.stringify({ studentId: sid, weak: report.weak.map((w) => w.skill) })]);
  });
  redirect(`/student/mock/${id}`);
}

export async function updatePathItem(form: FormData) {
  const { sid, tid, actor } = await me();
  const pathId = Number(form.get("path"));
  const itemId = String(form.get("item"));
  const submission = String(form.get("submission") ?? "").trim();
  let msg = "Marked done.";
  await withTenant(tid, async (tx) => {
    const p = await one<{ items: PathItem[] }>(tx, "select items from learning_paths where id=$1 and student_id=$2", [pathId, sid]);
    if (!p) throw new Error("Path not found");
    const item = p.items.find((i) => i.id === itemId);
    if (!item) throw new Error("Task not found");
    let status: PathItem["status"] = "done";
    if (item.kind === "project") {
      const m = submission.match(/^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/?$/);
      if (!m) { msg = "!Submit the project as a GitHub repo link (https://github.com/user/repo)."; return; }
      status = "submitted";
      msg = "Submitted. Your mentor will review the repo; a walkthrough sign-off verifies the skill.";
      await tx.query("insert into agent_actions (tenant_id, agent, kind, summary, payload, affects_candidacy) values ($1,'gap-bridging-agent','evidence.review',$2,$3,false)",
        [tid, `Review project "${item.title}" submitted by student ${sid}`, JSON.stringify({ studentId: sid, skill: item.skill, url: submission, pathId, itemId })]);
    }
    const items = p.items.map((i) => (i.id === itemId ? { ...i, status, submission: submission || undefined } : i));
    await tx.query("update learning_paths set items=$2 where id=$1", [pathId, JSON.stringify(items)]);
    await audit(tx, tid, actor, "path.item_updated", "learning_path", pathId, { itemId, status });
  });
  revalidatePath("/student/path");
  back("/student/path", msg);
}

// ---------------- Drives ----------------
export async function applyDrive(form: FormData) {
  const { sid, tid, actor } = await me();
  const driveId = Number(form.get("drive"));
  const msg = await withTenant(tid, async (tx) => {
    const d = await one<{ ctc: string; rules: never; status: string }>(tx, "select d.ctc, d.status, r.rules from drives d join rule_sets r on r.id=d.rule_set_id where d.id=$1", [driveId]);
    if (!d || !["scheduled", "open"].includes(d.status)) return "!This drive is not accepting applications";
    const dec = await one<{ eligible: boolean; status: string }>(tx, "select eligible, status from eligibility_decisions where drive_id=$1 and student_id=$2", [driveId, sid]);
    const ok = dec ? dec.eligible && dec.status !== "pending_review" : evaluate(d.rules, await snapshotFor(tx, sid), Number(d.ctc)).eligible;
    if (!ok) return "!You're not eligible for this drive. See which rule failed below.";
    await tx.query("insert into applications (tenant_id, drive_id, student_id) values ($1,$2,$3) on conflict do nothing", [tid, driveId, sid]);
    await audit(tx, tid, actor, "application.submitted", "drive", driveId, {});
    return "Applied. Your verified profile is what the recruiter will see.";
  });
  back("/student/drives", msg);
}

export async function appeal(form: FormData) {
  const { sid, tid, actor } = await me();
  const decisionId = Number(form.get("decision"));
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000);
  if (reason.length < 10) back("/student/drives", "!Explain your appeal in a sentence or two");
  await withTenant(tid, async (tx) => {
    const d = await one<{ id: number }>(tx, "select id from eligibility_decisions where id=$1 and student_id=$2", [decisionId, sid]);
    if (!d) throw new Error("Decision not found");
    await tx.query("insert into appeals (tenant_id, decision_id, student_id, reason) values ($1,$2,$3,$4)", [tid, decisionId, sid, reason]);
    await audit(tx, tid, actor, "appeal.filed", "eligibility_decision", decisionId, { reason });
  });
  back("/student/drives", "Appeal filed. The T&P officer will review the exact rule version and inputs used.");
}
