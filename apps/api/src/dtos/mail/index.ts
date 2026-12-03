import { z } from 'zod';

export const draftMailDto = z.object({
  brief: z.string().trim().min(3, 'Say what the email is about').max(8000),
});
export type DraftMailDto = z.infer<typeof draftMailDto>;

export const sendMailDto = z.object({
  subject: z.string().trim().min(1, 'Add a subject').max(200),
  body: z.string().trim().min(1, 'Write the message').max(20_000),
  /** which page of recipients; the admin page loops until the answer's `next` is null */
  page: z.number().int().min(1).default(1),
  /** send only to the admin's own address, with [Test] in the subject */
  test: z.boolean().default(false),
});
export type SendMailDto = z.infer<typeof sendMailDto>;
