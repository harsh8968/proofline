import { STATE_LABEL, type SkillState } from "@/lib/engine/skills";

const STATE_COLOR: Record<SkillState | "missing", string> = {
  verified: "var(--color-verified)", evidence_linked: "var(--color-linked)", observed: "var(--color-observed)",
  claimed: "var(--color-claimed)", expired: "var(--color-expired)", missing: "var(--color-line)",
};
const LEVEL: Record<SkillState | "missing", number> = { missing: 0, claimed: 1, observed: 2, evidence_linked: 3, verified: 4, expired: 0 };

/** Page title. `eyebrow` is wayfinding context (college · batch · section), not a decorative kicker. */
export function PageHeader({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-5">
      <div className="max-w-3xl">
        <p className="text-[13px] text-ink-2">{eyebrow}</p>
        <h1 className="mt-1 font-display text-[1.75rem] font-bold leading-tight tracking-[-0.01em] text-ink md:text-[2rem]">{title}</h1>
        {children && <div className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ink-2">{children}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/**
 * A titled section of the page. Unboxed by default: layout and whitespace separate sections.
 * `surface` gives it a tinted panel, reserved for forms, where the box is the interaction.
 */
export function Card({ title, eyebrow, children, className = "", actions, surface = false }: { title?: string; eyebrow?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode; surface?: boolean }) {
  return (
    <section className={`${surface ? "rounded-lg bg-wash p-5" : ""} ${className}`}>
      {(title || eyebrow) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            {title && <h2 className="font-display text-lg font-bold leading-snug">{title}</h2>}
            {eyebrow && <p className="text-[13px] text-ink-2">{eyebrow}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** One figure in a metric strip. Grid parents get a divided row, not a mosaic of boxes. */
export function Stat({ label, value, unit, note, tone }: { label: string; value: React.ReactNode; unit?: string; note?: string; tone?: "good" | "warn" | "bad" }) {
  const c = tone === "good" ? "text-verified" : tone === "warn" ? "text-observed" : tone === "bad" ? "text-expired" : "text-ink";
  return (
    <div className="border-l border-line pl-4">
      <p className="text-[13px] font-medium text-ink-2">{label}</p>
      <p className={`mt-0.5 font-display text-[2rem] font-bold leading-none tracking-tight ${c}`}>
        {value}
        {unit && <span className="ml-0.5 text-base font-semibold text-ink-2">{unit}</span>}
      </p>
      {note && <p className="mt-1 text-xs text-ink-2">{note}</p>}
    </div>
  );
}

export function StateChip({ state }: { state: SkillState }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: STATE_COLOR[state] }}>
      <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLOR[state] }} />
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
      <span className={`relative flex items-end ${compact ? "gap-[2px]" : "gap-[3px]"}`}>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`${compact ? "w-[7px]" : "w-[9px]"} rounded-[2px]`}
            style={{ height: `${(compact ? 4 : 6) + i * (compact ? 2 : 3)}px`, background: i <= lvl ? STATE_COLOR[state] : "var(--color-line)" }} />
        ))}
        {state === "expired" && <span className="absolute inset-x-[-3px] top-1/2 h-[2px] -rotate-12 rounded bg-expired" />}
      </span>
      {!compact && <span className="w-[7.5rem] text-xs font-semibold" style={{ color: state === "missing" ? "var(--color-claimed)" : STATE_COLOR[state] }}>{label}</span>}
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
      <span className="w-10 text-right text-xs font-medium tabular-nums">{value}%</span>
    </span>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "accent" }) {
  const cls = {
    neutral: "bg-wash text-ink-2", good: "bg-[#e3f2ea] text-verified",
    warn: "bg-[#fbefdc] text-observed", bad: "bg-[#fbe6e4] text-expired", accent: "bg-ink text-white",
  }[tone];
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export function Why({ items, title = "Why" }: { items: string[]; title?: string }) {
  return (
    <details className="group mt-1 text-sm">
      <summary className="cursor-pointer select-none text-xs font-semibold text-ink-2 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">{title}</summary>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-ink-2">{items.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </details>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-wash px-4 py-6 text-center text-sm text-ink-2">{children}</p>;
}

/** Visible label above a control. Placeholders are examples, never the only label. */
export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

export function Flash({ msg }: { msg?: string | string[] }) {
  const m = Array.isArray(msg) ? msg[0] : msg;
  if (!m) return null;
  const bad = m.startsWith("!");
  return (
    <p role="status" className={`mb-6 flex items-start gap-2 rounded-md px-4 py-2.5 text-sm font-medium ${bad ? "bg-[#fbe6e4] text-expired" : "bg-[#e3f2ea] text-verified"}`}>
      <span aria-hidden>{bad ? "✕" : "✓"}</span>{bad ? m.slice(1) : m}
    </p>
  );
}

export const fmtDate = (d: string | Date | null | undefined): string =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";
export const fmtDateTime = (d: string | Date): string =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
