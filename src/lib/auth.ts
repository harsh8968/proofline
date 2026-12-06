import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one, withSystem } from "./db";

export type Role = "student" | "officer" | "dept_head" | "recruiter" | "uni_admin";

export interface SessionUser {
  id: string;
  tenant_id: string | null;
  university_id: string | null;
  role: Role;
  name: string;
  email: string;
  title: string | null;
  student_id: string | null;
  company_id: string | null;
  branch: string | null;
  tenant_name: string | null;
}

export const SESSION_COOKIE = "piq_session";

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return (await withSystem((tx) => one<SessionUser>(tx,
    `select u.*, t.name as tenant_name from sessions s join users u on u.id = s.user_id
     left join tenants t on t.id = u.tenant_id where s.token = $1 and s.created_at > now() - interval '12 hours'`, [token]))) ?? null;
}

export function homeFor(role: Role): string {
  return { student: "/student", officer: "/officer", dept_head: "/officer", recruiter: "/recruiter", uni_admin: "/university" }[role];
}

/** Gate a page or action to roles. Tenant-scoped roles always carry a tenant_id, which scopes every query via RLS. */
export async function requireRole(...roles: Role[]): Promise<SessionUser & { tenant_id: string }> {
  const u = await currentUser();
  if (!u) redirect("/");
  if (!roles.includes(u.role)) redirect(homeFor(u.role));
  if (u.role !== "uni_admin" && !u.tenant_id) redirect("/");
  return u as SessionUser & { tenant_id: string };
}

export const actorOf = (u: SessionUser): string => `${u.role}:${u.id}`;
