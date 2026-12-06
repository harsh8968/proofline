"use server";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { actorOf, requireRole } from "@/lib/auth";
import { one, withTenant, type Tx } from "@/lib/db";

async function expectError(tx: Tx, sql: string, params: unknown[]): Promise<boolean> {
  try {
    await tx.query("savepoint probe");
    await tx.query(sql, params);
    await tx.query("release savepoint probe");
    return false;
  } catch {
    await tx.query("rollback to savepoint probe");
    return true;
  }
}

/** Live cross-tenant leak test: runs as the app role with no WHERE filters and tries to escape the tenant. */
export async function runIsolationTest() {
  const u = await requireRole("officer", "dept_head");
  const tid = u.tenant_id;
  const other = tid === "nit" ? "rce" : "nit";
  const r = await withTenant(tid, async (tx) => {
    const all = Number((await one<{ n: number }>(tx, "select count(*) n from students"))!.n);
    const foreign = Number((await one<{ n: number }>(tx, "select count(*) n from students where tenant_id = $1", [other]))!.n);
    const insertBlocked = await expectError(tx, "insert into companies (id, tenant_id, name, email) values ('leak-test', $1, 'Leak', 'x@y.z')", [other]);
    const keyBlocked = await expectError(tx, "select sign_private_key from tenants limit 1", []);
    const auditBlocked = await expectError(tx, "update audit_log set actor='tampered' where seq=1", []);
    const pass = foreign === 0 && insertBlocked && keyBlocked && auditBlocked;
    await audit(tx, tid, actorOf(u), "security.isolation_test", "tenant", tid, { all, foreign, insertBlocked, keyBlocked, auditBlocked, pass });
    return { all, foreign, insertBlocked, keyBlocked, auditBlocked, pass };
  });
  const m = `${r.pass ? "PASS" : "!FAIL"}: unfiltered SELECT saw ${r.all} students, ${r.foreign} from ${other.toUpperCase()}. Cross-tenant INSERT ${r.insertBlocked ? "blocked" : "ALLOWED"}. Signing-key read ${r.keyBlocked ? "blocked" : "ALLOWED"}. Audit-log UPDATE ${r.auditBlocked ? "blocked" : "ALLOWED"}.`;
  redirect(`/officer/audit?msg=${encodeURIComponent(m.startsWith("!") ? m : m)}`);
}
