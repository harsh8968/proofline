// Predictive placement agent: a transparent logistic model. Every factor's contribution is shown, never a bare score.
export interface PredictInput {
  readiness: number; // 0-100 role readiness from verified skills
  mockPct: number | null; // latest mock drive %, null if none
  progressPct: number | null; // learning path completion %, null if none
  cgpa: number;
  backlogs: number;
  isMinor: boolean;
}

export interface Factor {
  label: string;
  contribution: number; // log-odds points
  detail: string;
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function predict(p: PredictInput): { probability: number; factors: Factor[] } {
  const factors: Factor[] = [
    { label: "Verified skills for target role", contribution: 3.2 * (p.readiness / 100 - 0.5), detail: `${p.readiness}% role readiness` },
    {
      label: "Mock drive", contribution: p.mockPct == null ? -0.4 : 2.0 * (p.mockPct / 100 - 0.5),
      detail: p.mockPct == null ? "No mock drive taken yet" : `Latest mock drive ${p.mockPct}%`,
    },
    { label: "Academics", contribution: 0.35 * (p.cgpa - 7) - 0.6 * p.backlogs, detail: `CGPA ${p.cgpa}, ${p.backlogs} backlog(s)` },
  ];
  // No behavioural signals for under-18 students (DPDP Act 2023, s.9).
  if (!p.isMinor && p.progressPct != null) factors.push({ label: "Learning path progress", contribution: 1.0 * (p.progressPct / 100 - 0.4), detail: `${p.progressPct}% of tasks done` });
  const logit = 0.6 + factors.reduce((a, f) => a + f.contribution, 0);
  return { probability: Math.round(sigmoid(logit) * 100) / 100, factors: factors.map((f) => ({ ...f, contribution: Math.round(f.contribution * 100) / 100 })) };
}

export const AT_RISK_BELOW = 0.5;
