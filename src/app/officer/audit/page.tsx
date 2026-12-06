import { requireRole } from "@/lib/auth";
import { rows, withTenant } from "@/lib/db";
import { verifyChain, type ChainRow } from "@/lib/audit";
import { closeDataRequest, decideRecruiter } from "@/app/actions/officer";
import { runIsolationTest } from "@/app/actions/security";
import { Card, Flash, PageHeader, Pill, fmtDateTime } from "@/components/ui";

export default async function Audit({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    chain: await rows<ChainRow>(tx, "select * from audit_log order by seq"),
    access: await rows<{ id: number; status: string; name: string; title: string; email: string }>(tx, "select r.id, r.status, u.name, u.title, u.email from recruiter_access r join users u on u.id=r.user_id"),
    reqs: await rows<{ id: number; kind: string; status: string; name: string; created_at: string }>(tx, "select r.*, s.name from data_requests r join students s on s.id=r.student_id order by r.created_at desc"),
  }));
  const v = verifyChain(d.chain);
  const recent = [...d.chain].reverse().slice(0, 60);

  return (
    <>
      <PageHeader eyebrow="Trust layer" title="Audit & access"
        actions={<form action={runIsolationTest}><button className="btn btn-primary">Run cross-tenant leak test</button></form>}>
        An append-only, hash-chained log of profile changes, verifications, eligibility decisions, agent actions and data access. The database rejects any edit, and the chain check detects tampering.
      </PageHeader>
      <Flash msg={msg} />
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className={`card px-4 py-3 ${v.ok ? "border-emerald-300" : "border-red-300"}`}>
          <p className="eyebrow">Hash chain</p>
          <p className={`font-display text-2xl font-bold ${v.ok ? "text-verified" : "text-expired"}`}>{v.ok ? "Intact" : `Broken at #${v.brokenAt}`}</p>
          <p className="text-xs text-ink-2">{v.checked} entries re-hashed just now (SHA-256)</p>
        </div>
        <div className="card px-4 py-3"><p className="eyebrow">Isolation</p><p className="font-display text-2xl font-bold">Postgres RLS</p><p className="text-xs text-ink-2">FORCE row-level security on {`24`} tables; app runs as a non-owner role</p></div>
        <div className="card px-4 py-3"><p className="eyebrow">Latest hash</p><p className="break-all font-mono text-xs">{d.chain.at(-1)?.hash}</p></div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card eyebrow={`Most recent ${recent.length} of ${d.chain.length}`} title="Audit trail">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>#</th><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Hash</th></tr></thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={String(r.seq)}>
                    <td className="font-mono text-xs">{String(r.seq)}</td>
                    <td className="whitespace-nowrap font-mono text-xs">{fmtDateTime(r.ts)}</td>
                    <td className="font-mono text-xs">{r.actor}</td>
                    <td className="text-xs">{r.action}</td>
                    <td className="font-mono text-xs">{r.entity}{r.entity_id ? `:${r.entity_id}` : ""}</td>
                    <td className="font-mono text-[10px] text-ink-2" title={`prev ${r.prev_hash}`}>{r.hash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-5">
          <Card eyebrow="Officer-approved access only" title="Recruiter access">
            <ul className="divide-y divide-line">
              {d.access.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span><span className="font-medium">{a.name}</span><span className="block text-xs text-ink-2">{a.title}</span></span>
                  <span className="flex items-center gap-2">
                    <Pill tone={a.status === "approved" ? "good" : a.status === "pending" ? "warn" : "bad"}>{a.status}</Pill>
                    {u.role === "officer" && <form action={decideRecruiter}><input type="hidden" name="access" value={a.id} /><button name="decision" value={a.status === "approved" ? "revoke" : "approve"} className="btn text-xs">{a.status === "approved" ? "Revoke" : "Approve"}</button></form>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card eyebrow="DPDP data-principal rights" title="Data requests">
            <ul className="space-y-2 text-sm">
              {d.reqs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>{r.name}: {r.kind}</span>
                  {r.status === "open" && u.role === "officer" ? <form action={closeDataRequest}><input type="hidden" name="req" value={r.id} /><button className="btn text-xs">{r.kind === "erasure" ? "Erase & close" : "Mark done"}</button></form> : <Pill>{r.status}</Pill>}
                </li>
              ))}
              {!d.reqs.length && <li className="text-ink-2">No requests.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
