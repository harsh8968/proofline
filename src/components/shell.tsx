import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { NavLinks } from "./nav-links";

const NAV: Record<string, { href: string; label: string }[]> = {
  student: [
    { href: "/student", label: "Overview" }, { href: "/student/profile", label: "Skill profile" }, { href: "/student/targets", label: "Target companies" },
    { href: "/student/mock", label: "Mock drive" }, { href: "/student/path", label: "Learning path" }, { href: "/student/drives", label: "My drives" },
    { href: "/student/privacy", label: "Privacy & consent" },
  ],
  officer: [
    { href: "/officer", label: "Dashboard" }, { href: "/officer/agents", label: "Approvals" }, { href: "/officer/students", label: "Students" },
    { href: "/officer/market", label: "Industry demand" }, { href: "/officer/drives", label: "Drives & calendar" }, { href: "/officer/rules", label: "Eligibility rules" },
    { href: "/officer/mail", label: "Company outreach" }, { href: "/officer/mock", label: "Mock drive setup" }, { href: "/officer/fairness", label: "Fairness check" },
    { href: "/officer/reports", label: "Reports & export" }, { href: "/officer/audit", label: "Audit & access" },
  ],
  recruiter: [{ href: "/recruiter", label: "Candidate search" }, { href: "/recruiter/drives", label: "My drives" }],
  uni_admin: [{ href: "/university", label: "University overview" }],
};
NAV.dept_head = NAV.officer;

const ROLE_LABEL: Record<string, string> = { student: "Student", officer: "T&P Officer", dept_head: "Department head", recruiter: "Recruiter", uni_admin: "University admin" };

export function Shell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="no-print flex shrink-0 flex-col bg-ink text-white md:sticky md:top-0 md:h-screen md:w-60">
        <Link href="/" className="flex items-baseline gap-2 px-5 pb-4 pt-5">
          <span className="font-display text-xl font-extrabold tracking-tight">Proofline</span>
          <span className="font-mono text-[10px] text-white/50">v1</span>
        </Link>
        <div className="mx-4 mb-4 rounded-lg border border-white/15 bg-white/5 px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-white/50">{user.role === "uni_admin" ? "University scope" : "Tenant"}</p>
          <p className="text-sm font-medium leading-snug">{user.tenant_name ?? "Western State Technical University"}</p>
          <p className="mt-1 flex items-center gap-1 font-mono text-[10px] text-emerald-300">
            <span aria-hidden>■</span>{user.role === "uni_admin" ? "aggregates only, no student rows" : "data isolated by Postgres RLS"}
          </p>
        </div>
        <NavLinks items={NAV[user.role] ?? []} />
        <div className="mt-auto border-t border-white/10 px-5 py-4 text-sm">
          <p className="font-medium">{user.name}</p>
          <p className="text-xs text-white/60">{ROLE_LABEL[user.role]}{user.branch ? ` · ${user.branch}` : ""}</p>
          <form action={logout} className="mt-2">
            <button className="text-xs text-white/70 underline-offset-2 hover:text-white hover:underline">Switch user</button>
          </form>
        </div>
      </aside>
      <main className="ledger min-w-0 flex-1 px-5 py-7 md:px-10">{children}</main>
    </div>
  );
}
