import { requireRole } from "@/lib/auth";
import { one, rows, withTenant } from "@/lib/db";
import { recordReply, runAllocationAgent, saveTemplate, sendBulk } from "@/app/actions/officer";
import { Card, Flash, PageHeader, Pill, fmtDateTime } from "@/components/ui";

export default async function Mail({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const u = await requireRole("officer", "dept_head");
  const d = await withTenant(u.tenant_id, async (tx) => ({
    t: await one<{ subject: string; body: string }>(tx, "select subject, body from mail_templates limit 1"),
    out: await rows<{ id: number; company: string; email: string; status: string; sent_at: string; reply: string | null; replied_at: string | null }>(tx,
      "select m.*, c.name company, c.email from mail_outbox m join companies c on c.id=m.company_id order by (m.status='replied') desc, m.sent_at desc"),
    companies: await one<{ n: number }>(tx, "select count(*) n from companies"),
  }));
  const replied = d.out.filter((m) => m.status === "replied").length;

  return (
    <>
      <PageHeader eyebrow={`Company database · ${d.companies?.n} companies`} title="Company outreach"
        actions={u.role === "officer" ? <form action={sendBulk}><button className="btn btn-primary">Send invitation to all companies</button></form> : null}>
        Set the invitation once and send it to every company in one click. Replies are tracked, and the scheduling agent reads each reply, picks a clash-free slot and proposes the drive for you to confirm.
      </PageHeader>
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <Card eyebrow="Template" title="Invitation mail">
          <form action={saveTemplate} className="space-y-2">
            <input name="subject" className="input" defaultValue={d.t?.subject} aria-label="Subject" />
            <textarea name="body" rows={12} className="input text-sm" defaultValue={d.t?.body} aria-label="Body" />
            <p className="text-[11px] text-ink-2">{"{{company}}"} is replaced with each company&rsquo;s name.</p>
            {u.role === "officer" && <button className="btn w-full">Save template</button>}
          </form>
        </Card>
        <Card eyebrow={`${d.out.length} sent · ${replied} replied (${d.out.length ? Math.round((replied / d.out.length) * 100) : 0}%)`} title="Outbox and replies">
          <ul className="divide-y divide-line">
            {d.out.map((m) => (
              <li key={m.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{m.company} <span className="font-mono text-[11px] font-normal text-ink-2">{m.email}</span></span>
                  <Pill tone={m.status === "replied" ? "good" : m.status === "allocated" ? "violet" : "neutral"}>{m.status}</Pill>
                </div>
                <p className="font-mono text-[11px] text-ink-2">Sent {fmtDateTime(m.sent_at)}{m.replied_at ? ` · replied ${fmtDateTime(m.replied_at)}` : ""}</p>
                {m.reply && <blockquote className="mt-1 border-l-2 border-violet/40 pl-3 text-sm text-ink-2">{m.reply}</blockquote>}
                {m.status === "replied" && (
                  <form action={runAllocationAgent} className="mt-2"><input type="hidden" name="mail" value={m.id} /><button className="btn text-xs">Run scheduling agent on this reply</button></form>
                )}
                {m.status === "sent" && u.role === "officer" && (
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer text-violet">Record a reply</summary>
                    <form action={recordReply} className="mt-1 flex gap-2">
                      <input type="hidden" name="mail" value={m.id} />
                      <input name="reply" className="input" placeholder="Paste the reply, e.g. We can visit on 28 Jan for backend roles" aria-label="Reply text" />
                      <button className="btn shrink-0">Save</button>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
