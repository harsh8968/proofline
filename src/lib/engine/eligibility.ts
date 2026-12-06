// Declarative eligibility rules. Rule sets are immutable and versioned; every decision stores the version + inputs
// it was evaluated against, so it can be reproduced exactly or appealed.
import { skillName } from "../taxonomy";

export type Rule =
  | { kind: "min_cgpa"; value: number }
  | { kind: "max_backlogs"; value: number }
  | { kind: "branches"; value: string[] }
  | { kind: "batch"; value: number }
  | { kind: "verified_skills"; value: string[]; min?: number }
  | { kind: "offer_policy"; maxOffers: number; dreamMultiplier: number };

export interface StudentSnapshot {
  cgpa: number;
  backlogs: number;
  branch: string;
  batch: number;
  verifiedSkills: string[];
  offers: number;
  bestOfferCtc: number;
}

export interface RuleResult {
  rule: Rule;
  pass: boolean;
  plain: string;
}

export function describeRule(r: Rule): string {
  switch (r.kind) {
    case "min_cgpa": return `CGPA at least ${r.value}`;
    case "max_backlogs": return r.value === 0 ? "No active backlogs" : `At most ${r.value} active backlogs`;
    case "branches": return `Branch is one of ${r.value.join(", ")}`;
    case "batch": return `Graduating batch ${r.value}`;
    case "verified_skills": {
      const n = r.min ?? r.value.length;
      return n === r.value.length ? `Verified in ${r.value.map(skillName).join(", ")}` : `Verified in at least ${n} of ${r.value.map(skillName).join(", ")}`;
    }
    case "offer_policy": return `Holds fewer than ${r.maxOffers} offer(s), or this CTC is ≥ ${r.dreamMultiplier}× the current best offer`;
  }
}

export function evaluate(rules: Rule[], s: StudentSnapshot, driveCtc: number): { eligible: boolean; results: RuleResult[] } {
  const results = rules.map((rule): RuleResult => {
    switch (rule.kind) {
      case "min_cgpa":
        return { rule, pass: s.cgpa >= rule.value, plain: `Your CGPA is ${s.cgpa}; the rule needs ${rule.value} or more.` };
      case "max_backlogs":
        return { rule, pass: s.backlogs <= rule.value, plain: `You have ${s.backlogs} active backlog(s); the rule allows ${rule.value}.` };
      case "branches":
        return { rule, pass: rule.value.includes(s.branch), plain: `Your branch is ${s.branch}; the drive is open to ${rule.value.join(", ")}.` };
      case "batch":
        return { rule, pass: s.batch === rule.value, plain: `You graduate in ${s.batch}; the drive is for ${rule.value}.` };
      case "verified_skills": {
        const have = rule.value.filter((k) => s.verifiedSkills.includes(k));
        const need = rule.min ?? rule.value.length;
        const missing = rule.value.filter((k) => !have.includes(k)).map(skillName);
        return {
          rule, pass: have.length >= need,
          plain: have.length >= need
            ? `Verified in ${have.map(skillName).join(", ")}.`
            : `Verified in ${have.length} of the ${need} needed. Not yet verified: ${missing.join(", ")}.`,
        };
      }
      case "offer_policy": {
        const dream = s.bestOfferCtc > 0 && driveCtc >= s.bestOfferCtc * rule.dreamMultiplier;
        const pass = s.offers < rule.maxOffers || dream;
        return {
          rule, pass,
          plain: s.offers === 0 ? "You don't hold an offer yet."
            : dream ? `You hold an offer of ₹${s.bestOfferCtc} LPA; this drive's ₹${driveCtc} LPA counts as a dream upgrade.`
            : `You hold ${s.offers} offer(s) (best ₹${s.bestOfferCtc} LPA). College policy limits further drives unless the CTC is ≥ ₹${(s.bestOfferCtc * rule.dreamMultiplier).toFixed(1)} LPA.`,
        };
      }
    }
  });
  return { eligible: results.every((r) => r.pass), results };
}

/** Validates officer-submitted rule JSON at the trust boundary. */
export function parseRules(input: unknown): Rule[] {
  if (!Array.isArray(input) || input.length === 0) throw new Error("Rules must be a non-empty list");
  return input.map((r: unknown, i): Rule => {
    const o = r as Record<string, unknown>;
    const bad = (msg: string) => new Error(`Rule ${i + 1}: ${msg}`);
    const num = (v: unknown, lo: number, hi: number) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < lo || n > hi) throw bad(`value must be a number between ${lo} and ${hi}`);
      return n;
    };
    switch (o?.kind) {
      case "min_cgpa": return { kind: "min_cgpa", value: num(o.value, 0, 10) };
      case "max_backlogs": return { kind: "max_backlogs", value: num(o.value, 0, 20) };
      case "batch": return { kind: "batch", value: num(o.value, 2000, 2100) };
      case "branches":
        if (!Array.isArray(o.value) || !o.value.length || !o.value.every((b) => typeof b === "string")) throw bad("value must be a list of branch codes");
        return { kind: "branches", value: o.value as string[] };
      case "verified_skills":
        if (!Array.isArray(o.value) || !o.value.length || !o.value.every((b) => typeof b === "string")) throw bad("value must be a list of skill ids");
        return { kind: "verified_skills", value: o.value as string[], min: o.min == null ? undefined : num(o.min, 1, (o.value as string[]).length) };
      case "offer_policy": return { kind: "offer_policy", maxOffers: num(o.maxOffers, 1, 5), dreamMultiplier: num(o.dreamMultiplier, 1, 5) };
      default: throw bad(`unknown kind "${String(o?.kind)}"`);
    }
  });
}
