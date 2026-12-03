import { prisma } from '../config/prisma.js';

export const mailRepository = {
  /** The linked Gmail, token included — server side only, never returned to a client. */
  mailer: (adminId: string) => prisma.adminMailer.findUnique({ where: { adminId } }),

  saveMailer: (adminId: string, email: string, refreshToken: string) =>
    prisma.adminMailer.upsert({
      where: { adminId },
      update: { email, refreshToken, connectedAt: new Date() },
      create: { adminId, email, refreshToken },
    }),

  removeMailer: (adminId: string) => prisma.adminMailer.deleteMany({ where: { adminId } }),

  /** Of these ids, the ones who unsubscribed. */
  optedOut: async (ids: string[]) =>
    new Set((await prisma.profile.findMany({ where: { id: { in: ids }, emailUpdates: false }, select: { id: true } })).map((p) => p.id)),

  unsubscribe: (id: string) => prisma.profile.updateMany({ where: { id }, data: { emailUpdates: false } }),

  isAdmin: async (id: string) => (await prisma.profile.findUnique({ where: { id }, select: { role: true } }))?.role === 'admin',
};
