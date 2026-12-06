import "server-only";
import { extractSkills, LANGUAGE_SKILLS } from "../taxonomy";

// Read-only, least-privilege ingestion: public endpoints only, no write scopes, no private repos.
const GH_USER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const LC_USER = /^[a-z0-9_-]{1,40}$/i;

export interface NewEvidence {
  type: "repo" | "leetcode";
  source: string;
  title: string;
  url: string;
  observed_at: string;
  details: Record<string, unknown>;
  skills: { skill: string; strength: number }[];
}

async function gh<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "placement-iq" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (res.status === 404) throw new Error("GitHub user not found. Check the username.");
  if (res.status === 403 || res.status === 429) throw new Error("GitHub rate limit reached. Try again later or set GITHUB_TOKEN.");
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  return res.json() as Promise<T>;
}

interface GhRepo { name: string; html_url: string; fork: boolean; pushed_at: string; description: string | null; topics?: string[]; size: number }

export async function ingestGithub(username: string, maxRepos = 6): Promise<NewEvidence[]> {
  if (!GH_USER.test(username)) throw new Error("That is not a valid GitHub username.");
  const repos = (await gh<GhRepo[]>(`/users/${username}/repos?per_page=50&sort=pushed`)).filter((r) => !r.fork && r.size > 0).slice(0, maxRepos);
  const out: NewEvidence[] = [];
  for (const repo of repos) {
    const [langs, commits, contributors] = await Promise.all([
      gh<Record<string, number>>(`/repos/${username}/${repo.name}/languages`),
      gh<{ commit: { author: { date: string } } }[]>(`/repos/${username}/${repo.name}/commits?author=${username}&per_page=100`).catch(() => []),
      gh<{ login: string; contributions: number }[]>(`/repos/${username}/${repo.name}/contributors?per_page=30`).catch(() => []),
    ]);
    const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
    const skills = new Map<string, number>();
    for (const [lang, bytes] of Object.entries(langs)) {
      const strength = Math.min(1, 0.3 * (bytes / total) + 0.7 * Math.min(1, bytes / 30_000));
      for (const sk of LANGUAGE_SKILLS[lang] ?? []) skills.set(sk, Math.max(skills.get(sk) ?? 0, Math.round(strength * 100) / 100));
    }
    for (const sk of extractSkills(`${repo.name.replace(/[-_]/g, " ")} ${repo.description ?? ""} ${(repo.topics ?? []).join(" ")}`)) skills.set(sk, Math.max(skills.get(sk) ?? 0, 0.5));
    if (commits.length) skills.set("git", Math.max(skills.get("git") ?? 0, Math.min(1, commits.length / 30)));
    const all = contributors.reduce((a, c) => a + c.contributions, 0);
    const mine = contributors.find((c) => c.login.toLowerCase() === username.toLowerCase())?.contributions ?? commits.length;
    const days = new Set(commits.map((c) => c.commit.author.date.slice(0, 10)));
    out.push({
      type: "repo", source: "GitHub", title: repo.name, url: repo.html_url, observed_at: repo.pushed_at,
      details: { languages: langs, commits: commits.length, activeDays: days.size, authoredPct: all ? Math.round((mine / all) * 100) : 100, description: repo.description },
      skills: [...skills].map(([skill, strength]) => ({ skill, strength })),
    });
  }
  return out;
}

export async function ingestLeetcode(username: string): Promise<NewEvidence> {
  if (!LC_USER.test(username)) throw new Error("That is not a valid LeetCode username.");
  const query = `query($u: String!) { matchedUser(username: $u) { submitStatsGlobal { acSubmissionNum { difficulty count } }
    tagProblemCounts { advanced { tagName problemsSolved } intermediate { tagName problemsSolved } fundamental { tagName problemsSolved } } } }`;
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST", headers: { "Content-Type": "application/json", Referer: "https://leetcode.com" },
    body: JSON.stringify({ query, variables: { u: username } }), cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`LeetCode returned ${res.status}. Their public API sometimes blocks servers; try again later.`);
  const json = (await res.json()) as { data?: { matchedUser?: { submitStatsGlobal: { acSubmissionNum: { difficulty: string; count: number }[] }; tagProblemCounts: Record<string, { tagName: string; problemsSolved: number }[]> } | null } };
  const u = json.data?.matchedUser;
  if (!u) throw new Error("LeetCode user not found.");
  const n = (d: string) => u.submitStatsGlobal.acSubmissionNum.find((x) => x.difficulty === d)?.count ?? 0;
  const solved = n("All");
  const tags = Object.values(u.tagProblemCounts).flat();
  const database = tags.filter((t) => /database/i.test(t.tagName)).reduce((a, t) => a + t.problemsSolved, 0);
  return {
    type: "leetcode", source: "LeetCode", title: `LeetCode: ${solved} problems solved`, url: `https://leetcode.com/u/${username}/`, observed_at: new Date().toISOString(),
    details: { solved, easy: n("Easy"), medium: n("Medium"), hard: n("Hard"), database },
    skills: [{ skill: "dsa", strength: Math.min(1, solved / 200) }, ...(database >= 8 ? [{ skill: "sql", strength: Math.min(1, database / 20) }] : [])],
  };
}
