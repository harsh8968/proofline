import "server-only";

// Optional LLM drafting for interview questions. Without ANTHROPIC_API_KEY the template agent is used instead.
// Output is always an officer-reviewed draft, never shown to students until approved.
export interface DraftQuestion {
  topic: string;
  prompt: string;
  rubric: string[][];
}

export async function draftInterviewQuestions(roleName: string, topics: string[]): Promise<DraftQuestion[] | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
      max_tokens: 1500,
      messages: [{
        role: "user",
        content: `Write ${topics.length} campus-interview questions for a fresher ${roleName}, one per topic id: ${topics.join(", ")}.
Return ONLY a JSON array of {"topic": <topic id>, "prompt": <question>, "rubric": [[<concept>, <synonym>...], ...4 concept groups, lowercase]}.`,
      }],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`LLM request failed (${res.status})`);
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = json.content?.find((c) => c.type === "text")?.text ?? "";
  const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as unknown;
  if (!Array.isArray(arr)) throw new Error("LLM returned no question list");
  return arr
    .filter((q): q is DraftQuestion => typeof q?.prompt === "string" && topics.includes(q?.topic) && Array.isArray(q?.rubric) && q.rubric.every((g: unknown) => Array.isArray(g) && g.every((x) => typeof x === "string")))
    .map((q) => ({ topic: q.topic, prompt: q.prompt.slice(0, 400), rubric: q.rubric.slice(0, 6).map((g) => g.slice(0, 6).map((x) => x.toLowerCase().slice(0, 40))) }));
}
