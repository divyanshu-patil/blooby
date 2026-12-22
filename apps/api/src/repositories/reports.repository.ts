import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export const reportsRepository = {
  create: (data: Prisma.AgentReportUncheckedCreateInput) => prisma.agentReport.create({ data, select: { id: true } }),
  list: (o: { status: string; q?: string; limit: number; cursor?: string }) => prisma.agentReport.findMany({
    where: { status: o.status, ...(o.q ? { OR: (['title', 'goal', 'description'] as const).map((k) => ({ [k]: { contains: o.q, mode: 'insensitive' as const } })) } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: o.limit + 1, ...(o.cursor ? { cursor: { id: o.cursor }, skip: 1 } : {}),
  }),
  setStatus: (id: string, status: string) => prisma.agentReport.updateMany({ where: { id }, data: { status } }),
};
