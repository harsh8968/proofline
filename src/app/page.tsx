import { login } from "./actions/auth";
import { rows, withSystem } from "@/lib/db";
import { Flash, Ladder } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Persona { id: string; name: string; role: string; title: string | null; tenant: string | null }

const ROLE_LABEL: Record<string, string> = { student: "Student", officer: "T&P Officer", dept_head: "Dept head", recruiter: "Recruiter", uni_admin: "University" };
const ROLE_ORDER = ["student", "officer", "dept_head", "recruiter", "uni_admin"];

export default async function Home({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const personas = await withSystem((tx) => rows<Persona>(tx, "select u.id, u.name, u.role, u.title, t.name tenant from users u left join tenants t on t.id = u.tenant_id"));
  const groups = new Map<string, Persona[]>();
  for (const p of personas.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))) {
    const k = p.tenant ?? "Western State Technical University";
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }

  return (
    <main className="ledger min-h-screen">
      <div className="mx-auto max-w-6xl px-6 py-12 md:py-16">
        <p className="eyebrow">Proofline · Agentic placement intelligence</p>
        <h1 className="mt-3 max-w-4xl font-display text-5xl font-extrabold leading-[1.02] tracking-tight md:text-7xl">
          No skill is verified<br />until the proof is in.
        </h1>
        <div className="mt-8 grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-start">
          <p className="max-w-xl text-lg leading-relaxed text-ink-2">
            Proofline turns student evidence (repositories, coding records, test scores and mentor sign-offs) into a skill profile
            recruiters can trust. It finds gaps before drive season and runs eligibility, scheduling and shortlists as versioned,
            auditable workflows. AI does the busywork. A placement officer approves anything that affects a student&rsquo;s chances.
          </p>
          <ol className="card divide-y divide-line">
            {([
              ["claimed", "Student lists the skill. No proof yet."],
              ["observed", "Some signal found, too thin to count."],
              ["evidence_linked", "Linked to a project or certificate."],
              ["verified", "Backed by coherent code, a test score or a mentor sign-off."],
              ["expired", "Proof is over a year old. Refresh to re-verify."],
            ] as const).map(([s, d]) => (
              <li key={s} className="flex items-center gap-4 px-4 py-2.5"><span className="w-44 shrink-0"><Ladder state={s} /></span><span className="text-sm text-ink-2">{d}</span></li>
            ))}
          </ol>
        </div>

        <section className="mt-14" aria-labelledby="signin">
          <h2 id="signin" className="font-display text-2xl font-bold">Sign in as a demo user</h2>
          <p className="mt-1 text-sm text-ink-2">Each college is a separate tenant. Sign in as users from both colleges to see that neither can read the other&rsquo;s data.</p>
          <Flash msg={msg} />
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {[...groups].map(([tenant, ps]) => (
              <div key={tenant} className="card p-4">
                <p className="eyebrow">{ps[0].role === "uni_admin" ? "University" : "College tenant"}</p>
                <h3 className="font-display text-lg font-bold leading-tight">{tenant}</h3>
                <ul className="mt-3 space-y-2">
                  {ps.map((p) => (
                    <li key={p.id}>
                      <form action={login}>
                        <input type="hidden" name="userId" value={p.id} />
                        <button className="group flex w-full items-center justify-between rounded-lg border border-line px-3 py-2 text-left transition-colors hover:border-violet hover:bg-violet-soft focus-visible:outline-2 focus-visible:outline-violet">
                          <span>
                            <span className="block text-sm font-medium">{p.name}</span>
                            <span className="block text-xs text-ink-2">{p.title}</span>
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-2 group-hover:text-violet">{ROLE_LABEL[p.role]} →</span>
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
