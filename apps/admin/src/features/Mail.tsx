import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Dialog, ErrorState, PageHeader, RELEASES, adminApi, useAsync } from '@blooby/studio';

const LINK_ERRORS: Record<string, string> = {
  access_denied: 'Google sign-in was cancelled.',
  expired: 'That link took too long or was not started here. Try again.',
  no_access: 'Google did not grant permission to send mail. Try again and allow it.',
  exchange: 'Google refused the sign-in. Check the OAuth client settings on the server.',
};

/**
 * Update emails. An admin links their own Gmail, drafts with the copilot's models (or by
 * hand), sends a test to themselves, then sends to everyone who has not unsubscribed —
 * page by page, so progress is visible and a quota stop says how far it got.
 */
export function Mail() {
  const { data, error, loading, reload } = useAsync(() => adminApi.mail(), []);
  const [params, setParams] = useSearchParams();
  const [brief, setBrief] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState<'link' | 'draft' | 'test' | 'send' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [progress, setProgress] = useState<{ sent: number; failed: { email: string; error: string }[] } | null>(null);

  const linked = params.get('gmail');
  const banner = linked === 'connected' ? 'Gmail linked.' : linked === 'error' ? (LINK_ERRORS[params.get('reason') ?? ''] ?? 'Linking Gmail did not work.') : null;

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind); setProblem(null); setNote(null);
    if (linked) setParams({}, { replace: true });
    try { await fn(); } catch (e) { setProblem(e instanceof Error ? e.message : 'That did not work.'); } finally { setBusy(null); }
  };

  const link = () => run('link', async () => { window.location.assign((await adminApi.connectGmail()).url); });
  const unlink = () => run('link', async () => { await adminApi.disconnectGmail(); reload(); });
  const draft = () => run('draft', async () => { const d = await adminApi.draftMail(brief); setSubject(d.subject); setBody(d.body); });
  const test = () => run('test', async () => {
    const r = await adminApi.sendMail({ subject, body, test: true });
    if (r.halted || r.failed.length) throw new Error(r.halted ?? r.failed[0]!.error);
    setNote(`Test sent to ${data?.account?.email}.`);
  });
  const sendAll = () => run('send', async () => {
    setConfirm(false);
    let page: number | null = 1, sent = 0;
    const failed: { email: string; error: string }[] = [];
    setProgress({ sent, failed });
    while (page !== null) {
      const r = await adminApi.sendMail({ subject, body, page });
      sent += r.sent;
      failed.push(...r.failed);
      setProgress({ sent, failed: [...failed] });
      if (r.halted) throw new Error(`Stopped after ${sent} sent: ${r.halted}`);
      page = r.next;
    }
    setNote(`Sent to ${sent} ${sent === 1 ? 'person' : 'people'}${failed.length ? `, ${failed.length} failed` : ''}.`);
  });

  const fromRelease = (version: string) => {
    const r = RELEASES.find((x) => x.version === version);
    if (r) setBrief(`What's new on blooby — ${r.title} (${r.date})\n\n${r.items.map((i) => `- ${i.title}: ${i.body}`).join('\n')}`);
  };

  const ready = !!subject.trim() && !!body.trim();

  return (
    <>
      <PageHeader title="Emails" subtitle="Tell people what's new — from your own Gmail, as “you via Blooby”." />

      <div className="page-body mail-page">
        {loading && <div className="skeleton" style={{ height: 240 }} />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {banner && <p className={linked === 'connected' ? 'setting-note' : 'setting-alert'}>{banner}</p>}
        {problem && <p className="setting-alert" role="alert">{problem}</p>}
        {note && <p className="setting-note" role="status">{note}</p>}

        {data && !loading && (
          <>
            <section className="setting-card">
              <strong>Sender</strong>
              {!data.configured ? (
                <p className="hint">
                  Gmail is not set up on this server. Add a Google OAuth client as GOOGLE_CLIENT_ID and
                  GOOGLE_CLIENT_SECRET in the API's environment (see apps/api/.env.example), then come back.
                </p>
              ) : data.account ? (
                <div className="setting-row">
                  <p className="hint" style={{ flex: 1 }}>
                    Emails go out as <b>{data.fromName}</b> &lt;{data.account.email}&gt; to {data.recipients} {data.recipients === 1 ? 'person' : 'people'} who
                    have a confirmed account and haven’t unsubscribed. Every email carries its own unsubscribe link.
                  </p>
                  <button className="btn" disabled={!!busy} onClick={() => void unlink()} title="Remove the link and revoke blooby's access to this Gmail">Unlink Gmail</button>
                </div>
              ) : (
                <div className="setting-row">
                  <p className="hint" style={{ flex: 1 }}>
                    Link your Gmail to send from it. blooby asks only for permission to send — it cannot read your mail.
                    Recipients will see <b>{data.fromName}</b>.
                  </p>
                  <button className="btn primary" disabled={!!busy} onClick={() => void link()} title="Sign in with Google and allow sending">Link Gmail</button>
                </div>
              )}
            </section>

            {data.account && (
              <>
                <section className="setting-card">
                  <strong>Draft with AI</strong>
                  <p className="hint">Say what the email is about, or start from a release. The draft lands below for you to edit.</p>
                  <select className="sel" value="" onChange={(e) => fromRelease(e.target.value)} title="Fill the brief from a What's New release">
                    <option value="">Start from a release…</option>
                    {RELEASES.slice(0, 12).map((r) => <option key={r.version} value={r.version}>{r.date} — {r.title}</option>)}
                  </select>
                  <textarea className="txt mail-brief" rows={5} value={brief} onChange={(e) => setBrief(e.target.value)}
                    placeholder="e.g. The new home page is live, and the editor now has curved text presets." title="What the email should say" />
                  <div className="setting-row">
                    <button className="btn tonal" disabled={!!busy || brief.trim().length < 3} onClick={() => void draft()} title="Write a subject and message from the brief">
                      {busy === 'draft' ? 'Drafting…' : subject || body ? 'Draft again' : 'Draft'}
                    </button>
                  </div>
                </section>

                <section className="setting-card">
                  <strong>Message</strong>
                  <label className="mail-field">
                    <span>Subject</span>
                    <input className="txt" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} title="Subject line" />
                  </label>
                  <label className="mail-field">
                    <span>Message</span>
                    <textarea className="txt" rows={12} value={body} onChange={(e) => setBody(e.target.value)} title="Plain text; a blank line starts a new paragraph, links become clickable" />
                  </label>
                  <div className="setting-row">
                    <button className="btn" disabled={!!busy || !ready} onClick={() => void test()} title={`Send only to ${data.account.email}, marked [Test]`}>
                      {busy === 'test' ? 'Sending…' : 'Send me a test'}
                    </button>
                    <button className="btn primary" disabled={!!busy || !ready || !data.recipients} onClick={() => setConfirm(true)} title="Send to everyone who hasn't unsubscribed">
                      {busy === 'send' ? `Sending… ${progress?.sent ?? 0} of ${data.recipients}` : `Send to ${data.recipients} ${data.recipients === 1 ? 'person' : 'people'}`}
                    </button>
                  </div>
                  {progress && progress.failed.length > 0 && (
                    <details className="mail-failed"><summary>{progress.failed.length} could not be sent</summary>
                      <ul>{progress.failed.map((f) => <li key={f.email}>{f.email} — {f.error}</li>)}</ul>
                    </details>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>

      {confirm && data?.account && (
        <Dialog title={`Send to ${data.recipients} people?`} onClose={() => setConfirm(false)}
          note={`“${subject}” goes out from ${data.fromName} <${data.account.email}>. Emails can't be unsent.`}
          actions={<>
            <button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn primary" onClick={() => void sendAll()}>Send</button>
          </>} />
      )}
    </>
  );
}
