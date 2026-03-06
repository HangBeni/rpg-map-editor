import type { z } from 'zod';

import { mapEventLogSchema } from '@/db/schemas/map-event-log';

export const mapEventLogRowSchema = mapEventLogSchema;
export type MapEventLogRow = z.infer<typeof mapEventLogRowSchema>;
