import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { predict } from "@/lib/engine/predict";
import { roleGap } from "@/lib/engine/gap";
import { requestData, setConsent } from "@/app/actions/student";
import { getSkills, getStudent, isMinor } from "@/lib/services/profile";
import { skillName } from "@/lib/taxonomy";
import { Card, Flash, PageHeader, Pill, StateChip, fmtDate } from "@/components/ui";

const PURPOSES: Record<string, { title: string; what: string }> = {
  github_ingest: { title: "Read my public GitHub repos", what: "Repo names, languages and your own commit history, read-only. Used only to evidence skills. Withdrawing deletes it." },
  leetcode_ingest: { title: "Read my LeetCode record", what: "Solved-problem counts by difficulty and topic. Withdrawing deletes it." },
  recruiter_visibility: { title: "Show my verified profile to approved recruiters", what: "Officer-approved recruiters can find you by verified skills. They never see unverified claims, category or gender." },
  analytics: { title: "Include me in cohort analytics", what: "Anonymous, aggregated batch reports (skill heatmaps, placement rate) used to plan training." },
};

export default async function Privacy({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("student");
  const sid = u.student_id!;
  const d = await withTenant(u.tenant_id, async (tx) => ({
    s: (await getStudent(tx, sid))!,
    consents: await rows<{ purpose: string; granted: boolean; changed_at: string; notice_version: string }>(tx, "select * from consents where student_id=$1", [sid]),
    skills: await getSkills(tx, sid),
    requests: await rows<{ kind: string; status: string; created_at: string }>(tx, "select * from data_requests where student_id=$1 order by created_at desc", [sid]),
    mock: (await rows<{ pct: number }>(tx, "select (report->>'totalPct')::int pct from mock_attempts where student_id=$1 and stage='done' order by completed_at desc limit 1", [sid]))[0],
  }));
  const minor = isMinor(d.s.dob);
  const states = Object.fromEntries(d.skills.map((k) => [k.skill, k.state]));
  const pr = predict({ readiness: roleGap(d.s.target_role, states).readiness, mockPct: d.mock?.pct ?? null, progressPct: null, cgpa: Number(d.s.cgpa), backlogs: d.s.backlogs, isMinor: minor });
  const verified = d.skills.filter((k) => k.state === "verified");

  return (
    <>
      <PageHeader eyebrow="Privacy & consent · DPDP Act 2023" title="You control your data">
        Each data source has its own purpose and its own switch. You can see why every score was given, download everything we hold, or ask for it to be erased.
      </PageHeader>
      <Flash msg={msg} />
      {minor && (
        <p className="mb-4 rounded-lg border border-violet/30 bg-violet-soft px-4 py-3 text-sm">
          You&rsquo;re under 18. External accounts stay off until a parent or guardian gives verified consent
          ({d.s.parental_consent ? <strong>recorded</strong> : <strong>not yet recorded</strong>}). We never use activity tracking or placement-risk prediction for under-18 students.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card eyebrow="Consent notice v1.2" title="Data sharing">
          <ul className="divide-y divide-line">
            {Object.entries(PURPOSES).map(([p, info]) => {
              const c = d.consents.find((x) => x.purpose === p);
              const on = c?.granted ?? false;
              return (
                <li key={p} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium">{info.title}</p>
                    <p className="text-sm text-ink-2">{info.what}</p>
                    {c && <p className="mt-0.5 font-mono text-[11px] text-ink-2">{on ? "Granted" : "Off"} · {fmtDate(c.changed_at)}</p>}
                  </div>
                  <form action={setConsent}>
                    <input type="hidden" name="purpose" value={p} /><input type="hidden" name="granted" value={String(!on)} />
                    <button className={`btn shrink-0 ${on ? "btn-danger" : "btn-ok"}`} disabled={!on && minor && !d.s.parental_consent && p !== "analytics"}>{on ? "Withdraw" : "Allow"}</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card eyebrow="Your rights" title="Access, erase, correct">
            <div className="flex flex-wrap gap-2">
              <a className="btn" href="/api/me/export">Download all my data (JSON)</a>
              <form action={requestData}><input type="hidden" name="kind" value="correction" /><button className="btn">Request a correction</button></form>
              <form action={requestData}><input type="hidden" name="kind" value="erasure" /><button className="btn btn-danger">Request erasure</button></form>
            </div>
            {d.requests.length > 0 && <ul className="mt-3 text-sm">{d.requests.map((r, i) => <li key={i}>{r.kind} · <Pill tone="warn">{r.status}</Pill> · {fmtDate(r.created_at)}</li>)}</ul>}
          </Card>
          <Card eyebrow="Portable proof" title="Verifiable credentials">
            <p className="mb-2 text-sm text-ink-2">Download a signed credential (W3C Verifiable Credential, Open Badges 3.0 shape) for any verified skill. Anyone can check it at /verify.</p>
            <div className="flex flex-wrap gap-1.5">
              {verified.map((k) => <a key={k.skill} className="btn text-xs" href={`/api/credential/${k.skill}`}>{skillName(k.skill)}</a>)}
              {!verified.length && <span className="text-sm text-ink-2">No verified skills yet.</span>}
            </div>
          </Card>
        </div>
      </div>

      <Card eyebrow="In plain words" title="Why every score was given" className="mt-5">
        {!minor && (
          <div className="mb-4 rounded-md bg-paper p-3 text-sm">
            <p className="font-medium">Placement outlook factors (what the forecasting model uses, before any officer review):</p>
            <ul className="mt-1 list-disc pl-5 text-ink-2">{pr.factors.map((f) => <li key={f.label}>{f.label}: {f.detail} ({f.contribution >= 0 ? "helps" : "holds back"})</li>)}</ul>
            <p className="mt-1 text-xs text-ink-2">You&rsquo;re never labelled &ldquo;at risk&rdquo; automatically. Only an officer can confirm that, and only to assign you a mentor.</p>
          </div>
        )}
        <ul className="grid gap-3 md:grid-cols-2">
          {d.skills.map((k) => (
            <li key={k.skill} className="rounded-md border border-line p-3 text-sm">
              <div className="flex items-center justify-between"><span className="font-medium">{skillName(k.skill)}</span><StateChip state={k.state} /></div>
              <ul className="mt-1 list-disc pl-5 text-ink-2">{k.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
