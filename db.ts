import { command, number, run, string } from '@drizzle-team/brocli';
import { format } from 'date-fns';
import { is, type Table } from 'drizzle-orm';
import { toCamelCase } from 'drizzle-orm/casing';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { join } from 'node:path';
import { z } from 'zod';

import { db } from '@/db';
import * as schema from '@/db/schema';

// Dynamic table names come from CLI args, so access the schema through a typed
// record instead of a computed reference on the imported namespace.
const schemaTables = schema as unknown as Record<string, PgTable>;

const tables = Object.values(schema)
  .filter((schema) => is(schema, PgTable))
  .map((table) => getTableConfig(table))
  .toSorted((a, b) => a.foreignKeys.length - b.foreignKeys.length);

const tableNames = tables.map((table) => toCamelCase(table.name)) as {
  [K in keyof typeof schema]: (typeof schema)[K] extends Table ? K : never;
}[keyof typeof schema][];

const dateColumns = [
  ...new Set(
    tables.flatMap((table) =>
      table.columns
        .filter((col) => col.dataType === 'date')
        .map((col) => toCamelCase(col.name))
    )
  ),
];

const load = command({
  name: 'load',
  options: {
    tables: string().default(tableNames.join(',')),
    batchSize: number().default(100),
    path: string().default('.db/load'),
    date: string().default(format(new Date(), 'yyyyMMdd')),
  },
  transform: (options) => {
    const tableValues = [...new Set(options.tables.split(',').filter(Boolean))];
    const parsedTableValues = z.literal(tableNames).array().parse(tableValues);
    return { ...options, tables: parsedTableValues };
  },
  handler: async ({ tables, batchSize, path, date }) => {
    await db.transaction(async (tx) => {
      for (const table of tables) {
        const tablePath = join(path, `${date}-${table}.json`);
        console.log(`Loading data from ${tablePath}`);
        const data = await Bun.file(tablePath).json();
        for (const row of data) {
          for (const column of dateColumns) {
            if (column in row) {
              row[column] = row[column] ? new Date(row[column]) : null;
            }
          }
        }
        for (let i = 0; i < data.length; i += batchSize) {
          const batch = data.slice(i, i + batchSize);
          await tx.insert(schemaTables[table]!).values(batch);
        }
      }
    });
    process.exit();
  },
});

const save = command({
  name: 'save',
  options: {
    tables: string().default(tableNames.join(',')),
    path: string().default('.db/save'),
    date: string().default(format(new Date(), 'yyyyMMdd')),
  },
  transform: (options) => {
    const tableValues = [...new Set(options.tables.split(',').filter(Boolean))];
    const parsedTableValues = z.literal(tableNames).array().parse(tableValues);
    return { ...options, tables: parsedTableValues };
  },
  handler: async ({ tables, path, date }) => {
    for (const table of tables) {
      const tablePath = join(path, `${date}-${table}.json`);
      console.log(`Saving data to ${tablePath}`);
      const data = await db.select().from(schemaTables[table]!);
      await Bun.write(tablePath, JSON.stringify(data, null, 2));
    }
    process.exit();
  },
});

run([load, save], {
  name: 'db',
  description: 'Database helper functions',
});
