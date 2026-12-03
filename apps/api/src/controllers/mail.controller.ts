import type { Request, Response } from 'express';
import { mailService } from '../services/mail.service.js';
import type { DraftMailDto, SendMailDto } from '../dtos/mail/index.js';

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · blooby</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#faf9f5;font:16px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0d0d0d">
<main style="max-width:420px;padding:32px;text-align:center"><h1 style="font-weight:500;font-size:28px;margin:0 0 12px">${title}</h1>${body}</main></body></html>`;

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export const mailController = {
  status: (req: Request, res: Response) => mailService.status(req.user!).then((r) => res.json(r)),
  connect: (req: Request, res: Response) => Promise.resolve(res.json(mailService.connectUrl(req.user!.id))),
  disconnect: (req: Request, res: Response) => mailService.disconnect(req.user!.id).then(() => res.status(204).end()),
  draft: (req: Request, res: Response) => mailService.draft(req.user!, (req.body as DraftMailDto).brief).then((r) => res.json(r)),
  send: (req: Request, res: Response) => mailService.send(req.user!, req.body as SendMailDto).then((r) => res.json(r)),

  /** Google's OAuth redirect. Public: the signed `state` is what says which admin started it. */
  callback: (req: Request, res: Response) =>
    mailService.callback({ code: str(req.query.code), state: str(req.query.state), error: str(req.query.error) || undefined })
      .then((to) => res.redirect(to)),

  /**
   * GET only asks. Mail scanners open every link in a message, so a GET that unsubscribed
   * would quietly unsubscribe people whose provider scans links; the button POSTs, and so
   * does Gmail's own one-click unsubscribe (RFC 8058).
   */
  unsubscribePage: (req: Request, res: Response) => {
    const t = str(req.query.t);
    res.type('html').send(page('Unsubscribe from blooby updates?',
      `<p style="color:#646462;margin:0 0 24px">You’ll stop getting update emails. Your account and projects are not affected.</p>
       <form method="post" action="?t=${encodeURIComponent(t)}"><button style="height:46px;padding:0 24px;border:0;border-radius:9999px;background:#0d0d0d;color:#fff;font:inherit;font-weight:600;font-size:15px;cursor:pointer">Unsubscribe</button></form>`));
    return Promise.resolve();
  },
  unsubscribe: (req: Request, res: Response) =>
    mailService.unsubscribe(str(req.query.t)).then((ok) => {
      res.status(ok ? 200 : 400).type('html').send(ok
        ? page('You’re unsubscribed', '<p style="color:#646462;margin:0">No more update emails. Thanks for using blooby.</p>')
        : page('That link didn’t work', '<p style="color:#646462;margin:0">It may have been copied incompletely. Try the link from the email again.</p>'));
    }),
};
