import { sql } from 'drizzle-orm';

import { gameSession } from '@/db/schema';

export const sessionExpirySql = sql`statement_timestamp() + interval '168 hours'`;
export const sessionRemainingMsSql = sql<number>`greatest(0, extract(epoch from (${gameSession.expiresAt} - statement_timestamp())) * 1000)::double precision`;
