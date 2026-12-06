"use client";
import { useState } from "react";

interface Result { valid: boolean; reason?: string; issuer?: string; subject?: string; achievement?: string; validUntil?: string | null }

export default function VerifyPage() {
  const [text, setText] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    try {
      const r = await fetch("/api/credential/verify", { method: "POST", body: text });
      setRes((await r.json()) as Result);
    } catch {
      setRes({ valid: false, reason: "Couldn't reach the verifier. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-wash px-6 py-12">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow">Proofline · public verifier</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight">Check a skill credential</h1>
        <p className="mt-2 text-ink-2">Paste the credential JSON a student shared with you. We check the college&rsquo;s signature and whether it has expired.</p>
        <label htmlFor="vc" className="sr-only">Credential JSON</label>
        <textarea id="vc" value={text} onChange={(e) => setText(e.target.value)} rows={12} className="input mt-5 font-mono text-xs" placeholder='{"@context": [...], "proof": {...}}' />
        <button onClick={check} disabled={!text.trim() || busy} className="btn btn-primary mt-3">{busy ? "Checking…" : "Verify credential"}</button>
        {res && (
          <div role="status" className={`mt-5 rounded-xl border p-4 ${res.valid ? "border-emerald-300 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
            <p className={`font-display text-xl font-bold ${res.valid ? "text-verified" : "text-expired"}`}>{res.valid ? "Valid credential" : "Not valid"}</p>
            {res.valid ? <p className="mt-1 text-sm">{res.achievement}, held by <strong>{res.subject}</strong>, issued by {res.issuer}. Valid until {res.validUntil?.slice(0, 10) ?? "no expiry"}.</p> : <p className="mt-1 text-sm">{res.reason}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
