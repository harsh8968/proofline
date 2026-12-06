import { NextResponse } from "next/server";
import { verifyCredential, type Credential } from "@/lib/credentials";
import { one, withSystem } from "@/lib/db";

// Public verifier: anyone holding a credential can check its signature against the issuing college's public key.
export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 50_000) return NextResponse.json({ valid: false, reason: "Credential too large" }, { status: 413 });
  let vc: Credential;
  try { vc = JSON.parse(text) as Credential; } catch { return NextResponse.json({ valid: false, reason: "Not valid JSON" }, { status: 400 }); }
  const tid = /^urn:proofline:tenant:([a-z0-9-]+)$/.exec(vc?.issuer?.id ?? "")?.[1];
  if (!tid) return NextResponse.json({ valid: false, reason: "Unknown issuer" });
  const t = await withSystem((tx) => one<{ sign_public_key: string; name: string }>(tx, "select sign_public_key, name from tenants where id=$1", [tid]));
  if (!t) return NextResponse.json({ valid: false, reason: "Unknown issuer" });
  if (!verifyCredential(vc, t.sign_public_key)) return NextResponse.json({ valid: false, reason: "Signature does not match. The credential was altered or not issued by this college." });
  if (vc.validUntil && Date.parse(vc.validUntil) < Date.now()) return NextResponse.json({ valid: false, reason: `Signature valid, but the credential expired on ${vc.validUntil.slice(0, 10)}` });
  return NextResponse.json({ valid: true, issuer: t.name, subject: vc.credentialSubject?.name, achievement: vc.credentialSubject?.achievement?.name, validUntil: vc.validUntil });
}
