// Gap-bridging agent: turns mock-drive weak areas + role gaps into tasks that each produce *new verifiable evidence*.
import { skillName } from "../taxonomy";

export interface PathItem {
  id: string;
  skill: string;
  kind: "practice" | "project" | "retake";
  title: string;
  detail: string;
  proof: string; // what evidence completing it produces
  status: "todo" | "submitted" | "done";
  submission?: string;
}

const PROJECTS: Record<string, string> = {
  sql: "Design a library-management schema (5+ normalised tables) and write 10 queries using joins, GROUP BY and a window function. Push to GitHub with a README.",
  dsa: "Solve 15 medium problems on arrays, hashing and two pointers; link your LeetCode profile so the record syncs.",
  rest: "Build a CRUD REST API for a todo app with validation, proper status codes and pagination. Push with tests.",
  docker: "Containerise one of your existing projects with a multi-stage Dockerfile and a docker-compose file for its database.",
  react: "Build a searchable product list in React with loading/error states and keyed lists. Deploy it and push the code.",
  javascript: "Write a small promise-based task queue with concurrency limits and unit tests.",
  python: "Write a CLI tool in Python that parses a CSV and outputs summary stats, with pytest tests.",
  system_design: "Write a one-page design doc for a URL shortener (API, data model, caching, scaling) and present it to your mentor.",
  statistics: "Analyse a public dataset: state a hypothesis, run a t-test, and explain the p-value in a notebook.",
  data_analysis: "Clean a messy public CSV with pandas, document every cleaning step, and publish 3 charts with insights.",
  ml: "Train and compare two classifiers on a public dataset with cross-validation; report precision/recall.",
  genai: "Build a small RAG demo over 10 PDFs with citations in the answers; push the code.",
  cloud: "Deploy a small app on a free cloud tier behind a load balancer/health check; document the setup.",
  linux: "Write 3 bash scripts (log rotation, disk alert, backup) and push them with a README.",
  cicd: "Add a GitHub Actions pipeline to one of your repos that runs lint + tests on every push.",
  aptitude: "Complete 3 timed aptitude sets (30 questions each) on your weakest topics.",
};

export function buildPath(
  role: string,
  weak: { skill: string; why: string }[],
  roleGaps: { skill: string }[],
): PathItem[] {
  const skills = [...new Set([...weak.map((w) => w.skill), ...roleGaps.map((g) => g.skill)])].slice(0, 4);
  const items: PathItem[] = [];
  for (const s of skills) {
    const name = skillName(s);
    const reason = weak.find((w) => w.skill === s)?.why ?? `${name} is a required skill for this role and is not verified yet.`;
    items.push(
      { id: `${s}-p1`, skill: s, kind: "practice", title: `${name} practice set 1`, detail: reason, proof: "Counts toward learning progress", status: "todo" },
      { id: `${s}-p2`, skill: s, kind: "practice", title: `${name} practice set 2`, detail: "Timed set on the topics you missed.", proof: "Counts toward learning progress", status: "todo" },
    );
    if (s !== "aptitude") {
      items.push({
        id: `${s}-proj`, skill: s, kind: "project", title: `Mini project: ${name}`,
        detail: PROJECTS[s] ?? `Build a small project that uses ${name} and push it to GitHub with a README.`,
        proof: "GitHub repo (verified via commit history) or mentor sign-off", status: "todo",
      });
    }
  }
  items.push({ id: "retake", skill: "aptitude", kind: "retake", title: `Retake the ${role} mock drive`, detail: "Measure the improvement after the tasks above.", proof: "New mock drive scores", status: "todo" });
  return items;
}
