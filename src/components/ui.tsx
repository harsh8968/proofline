import { STATE_LABEL, type SkillState } from "@/lib/engine/skills";

const STATE_COLOR: Record<SkillState | "missing", string> = {
  verified: "var(--color-verified)", evidence_linked: "var(--color-linked)", observed: "var(--color-observed)",
  claimed: "var(--color-claimed)", expired: "var(--color-expired)", missing: "var(--color-line)",
};
const LEVEL: Record<SkillState | "missing", number> = { missing: 0, claimed: 1, observed: 2, evidence_linked: 3, verified: 4, expired: 0 };

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink md:text-[2.15rem]">{title}</h1>
        {children && <div className="mt-2 text-[15px] leading-relaxed text-ink-2">{children}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ title, eyebrow, children, className = "", actions }: { title?: string; eyebrow?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || eyebrow) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2 className="font-display text-lg font-bold">{title}</h2>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, note, tone }: { label: string; value: React.ReactNode; unit?: string; note?: string; tone?: "good" | "warn" | "bad" }) {
  const c = tone === "good" ? "text-verified" : tone === "warn" ? "text-observed" : tone === "bad" ? "text-expired" : "text-ink";
  return (
    <div className="card px-4 py-3">
      <p className="eyebrow">{label}</p>
      <p className={`mt-1 font-display text-3xl font-bold tabular-nums ${c}`}>
        {value}
        {unit && <span className="ml-0.5 text-base font-medium text-ink-2">{unit}</span>}
      </p>
      {note && <p className="mt-0.5 text-xs text-ink-2">{note}</p>}
    </div>
  );
}

export function StateChip({ state }: { state: SkillState }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide"
      style={{ color: STATE_COLOR[state], borderColor: STATE_COLOR[state] }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATE_COLOR[state] }} />
      {STATE_LABEL[state]}
    </span>
  );
}

/** Signature element: the four-rung verification ladder. Expired shows as a struck-through, empty ladder. */
export function Ladder({ state, compact = false }: { state: SkillState | "missing"; compact?: boolean }) {
  const lvl = LEVEL[state];
  const label = state === "missing" ? "No record" : STATE_LABEL[state];
  return (
    <span className="inline-flex items-center gap-2" title={label} aria-label={`Skill state: ${label}`}>
      <span className={`relative flex ${compact ? "gap-[2px]" : "gap-[3px]"}`}>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`${compact ? "h-2.5 w-2" : "h-3.5 w-3"} rounded-[2px]`}
            style={{ background: i <= lvl ? STATE_COLOR[state] : "var(--color-line)", opacity: i <= lvl ? 0.35 + i * 0.1625 : 1 }} />
        ))}
        {state === "expired" && <span className="absolute inset-x-[-2px] top-1/2 h-[2px] -rotate-6 bg-expired" />}
      </span>
      {!compact && <span className="font-mono text-[11px] uppercase tracking-wide" style={{ color: STATE_COLOR[state] }}>{label}</span>}
    </span>
  );
}

export function Meter({ value, tone }: { value: number; tone?: string }) {
  const c = tone ?? (value >= 70 ? "var(--color-verified)" : value >= 45 ? "var(--color-observed)" : "var(--color-expired)");
  return (
    <span className="inline-flex w-full items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
        <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: c }} />
      </span>
      <span className="w-9 text-right font-mono text-xs tabular-nums">{value}%</span>
    </span>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "violet" }) {
  const cls = {
    neutral: "bg-paper text-ink-2 border-line", good: "bg-emerald-50 text-verified border-emerald-200",
    warn: "bg-amber-50 text-observed border-amber-200", bad: "bg-red-50 text-expired border-red-200", violet: "bg-violet-soft text-violet border-violet/30",
  }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

export function Why({ items, title = "Why" }: { items: string[]; title?: string }) {
  return (
    <details className="group mt-1 text-sm">
      <summary className="cursor-pointer select-none text-xs font-medium text-violet hover:underline">{title}</summary>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-ink-2">{items.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </details>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-ink-2">{children}</p>;
}

export function Flash({ msg }: { msg?: string | string[] }) {
  const m = Array.isArray(msg) ? msg[0] : msg;
  if (!m) return null;
  const bad = m.startsWith("!");
  return <p role="status" className={`mb-4 rounded-lg border px-4 py-2 text-sm ${bad ? "border-red-200 bg-red-50 text-expired" : "border-emerald-200 bg-emerald-50 text-verified"}`}>{bad ? m.slice(1) : m}</p>;
}

export const fmtDate = (d: string | Date | null | undefined): string =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";
export const fmtDateTime = (d: string | Date): string =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
