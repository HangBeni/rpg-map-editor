import { hash } from 'argon2';
import { ulid } from 'ulidx';

import { db } from '@/db';
import * as schema from '@/db/schema';

await db.transaction(async (tx) => {
  const userCount = await tx.$count(schema.user);
  if (!userCount) {
    console.log(`[⣷] No user found, creating the 'admin' user...`);
    const adminId = ulid();
    const userId = ulid();
    await tx.insert(schema.user).values({
      id: adminId,
      name: 'Admin',
      email: 'admin@justsapit.hu',
      emailVerified: true,
      role: 'admin',
      permissions: {
        showTodo: true,
      },
    });
    await tx.insert(schema.account).values({
      id: ulid(),
      accountId: adminId,
      providerId: 'credential',
      userId: adminId,
      password: await hash('admin-password'),
    });
    await tx.insert(schema.user).values({
      id: userId,
      name: 'User',
      email: 'user@justsapit.hu',
      emailVerified: true,
      role: 'user',
      permissions: {
        showTodo: true,
      },
    });
    await tx.insert(schema.account).values({
      id: ulid(),
      accountId: userId,
      providerId: 'credential',
      userId: userId,
      password: await hash('user-password'),
    });
    console.log(`[✓] 'user' user successfully created!`);
  }
});
console.log('[✓] Seed script completed successfully!');

process.exit();
