"use server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { homeFor, SESSION_COOKIE, type Role } from "@/lib/auth";
import { one, withSystem, withTenant } from "@/lib/db";

// Demo sign-in: pick a seeded persona. Production would put college SSO (OIDC/SAML) in front of this.
export async function login(form: FormData): Promise<void> {
  const userId = String(form.get("userId") ?? "");
  const user = await withSystem((tx) => one<{ id: string; role: Role; tenant_id: string | null }>(tx, "select id, role, tenant_id from users where id = $1", [userId]));
  if (!user) redirect("/?msg=!Unknown user");
  const token = randomBytes(32).toString("hex");
  await withSystem((tx) => tx.query("insert into sessions (token, user_id) values ($1, $2)", [token, user.id]));
  if (user.tenant_id) await withTenant(user.tenant_id, (tx) => audit(tx, user.tenant_id!, `${user.role}:${user.id}`, "auth.login", "user", user.id));
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
  redirect(homeFor(user.role));
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await withSystem((tx) => tx.query("delete from sessions where token = $1", [token]));
  jar.delete(SESSION_COOKIE);
  redirect("/");
}
