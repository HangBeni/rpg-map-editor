import { hash } from 'argon2';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulidx';

import { db } from '@/db';
import * as schema from '@/db/schema';
import { serverEnv } from '@/utils/server-env';

type SeedTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type SeedUser = {
  name: string;
  email: string;
  password: string;
  username?: string;
  emailVerified?: boolean;
};

const DEMO_USERS = {
  admin: {
    name: 'Admin',
    email: 'admin@mail.hu',
    password: 'admin-password',
    // Bare 'admin'/'user' are taken in the shared local DB, so use project-
    // distinct handles that still satisfy the username rule.
    username: 'rpgadmin',
  },
  user: {
    name: 'User',
    email: 'user@mail.hu',
    password: 'user-password',
    username: 'rpguser',
  },
};

// Auth-only test accounts (no demo maps). The owner is seeded unverified so the
// sign-in → verify-email → sign-in flow can be exercised; the test user is a
// plain verified account.
const TEST_ACCOUNTS = {
  owner: {
    name: 'Owner',
    email: serverEnv.OWNER_EMAIL,
    password: 'owner-password',
    emailVerified: false,
  },
  test: {
    name: 'Teszt János',
    email: 'teszt.janos@mail.hu',
    password: 'test-password',
    emailVerified: true,
  },
};

// The local Postgres is shared across projects, so an email-derived username can
// already be taken. Find the first free variant instead of failing on the unique
// constraint.
const findFreeUsername = async (tx: SeedTx, base: string): Promise<string> => {
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : `${base}_${i}`;
    const taken = await tx.query.user.findFirst({
      where: (table, { eq: userEq }) => userEq(table.username, candidate),
    });
    if (!taken) return candidate;
  }
  return `${base}_${ulid().slice(0, 6)}`;
};

const ensureDemoUser = async (tx: SeedTx, input: SeedUser) => {
  const existing = await tx.query.user.findFirst({
    where: (table, { eq: userEq }) => userEq(table.email, input.email),
  });

  let user = existing;
  if (!user) {
    const username = await findFreeUsername(
      tx,
      input.username ?? input.email.split('@')[0] ?? input.email
    );
    user = (
      await tx
        .insert(schema.user)
        .values({
          name: input.name,
          username,
          displayUsername: input.name,
          email: input.email,
          emailVerified: input.emailVerified ?? true,
        })
        .returning()
    )[0];
  }

  if (!user) {
    throw new Error(`Failed to create demo user for ${input.email}`);
  }

  const existingAccount = await tx.query.account.findFirst({
    where: (table, { and, eq: accountEq }) =>
      and(
        accountEq(table.userId, user.id),
        accountEq(table.providerId, 'credential')
      ),
  });

  const hashedPassword = await hash(input.password);

  if (existingAccount) {
    await tx
      .update(schema.account)
      .set({
        issuer: 'local:credential',
        accountId: user.id,
        password: hashedPassword,
      })
      .where(eq(schema.account.id, existingAccount.id));
  } else {
    await tx.insert(schema.account).values({
      id: ulid(),
      issuer: 'local:credential',
      accountId: user.id,
      providerId: 'credential',
      userId: user.id,
      password: hashedPassword,
    });
  }

  return user;
};

const buildDemoMaps = (input: {
  adminId: string;
  adminName: string;
  userId: string;
  userName: string;
}) =>
  [
    {
      id: 'demo-map-admin-obsidian-keep',
      ownerId: input.adminId,
      name: 'Obsidian Keep',
      width: 96,
      height: 72,
      chunkSize: 24,
      metadata: {
        demo: true,
        theme: 'Fortress breach',
        summary: 'Admin-owned control map with secret rooms and patrol routes.',
        scene: 'Moonlit assault on the outer walls',
        ownerName: input.adminName,
        activity: 'Fog updates and token movement',
        collaborators: [],
      },
    },
    {
      id: 'demo-map-admin-sky-docks',
      ownerId: input.adminId,
      name: 'Sky Docks',
      width: 84,
      height: 60,
      chunkSize: 20,
      metadata: {
        demo: true,
        theme: 'Airship convoy',
        summary: 'Admin-owned staging map for encounter pacing and initiative.',
        scene: 'Cargo cranes above a storm front',
        ownerName: input.adminName,
        collaborators: [input.userName],
      },
    },
    {
      id: 'demo-map-user-ember-market',
      ownerId: input.userId,
      name: 'Ember Market',
      width: 72,
      height: 72,
      chunkSize: 18,
      metadata: {
        demo: true,
        theme: 'Dense city crawl',
        summary:
          'User-owned market district map shared back to admin for planning.',
        scene: 'Packed alleys, vendor stalls, rooftop chases',
        ownerName: input.userName,
        collaborators: [],
      },
    },
    {
      id: 'demo-map-user-sunken-archive',
      ownerId: input.userId,
      name: 'Sunken Archive',
      width: 64,
      height: 88,
      chunkSize: 16,
      metadata: {
        demo: true,
        theme: 'Flooded dungeon',
        summary:
          'User-owned archive map used to demo shared exploration state.',
        scene: 'Collapsed stacks under waist-deep water',
        ownerName: input.userName,
        collaborators: [input.adminName],
      },
    },
  ] as const;

const buildDemoMemberships = (input: { adminId: string; userId: string }) =>
  [
    {
      mapId: 'demo-map-admin-sky-docks',
      userId: input.userId,
      role: 'viewer' as const,
    },
    {
      mapId: 'demo-map-user-sunken-archive',
      userId: input.adminId,
      role: 'viewer' as const,
    },
  ] as const;

await db.transaction(async (tx) => {
  console.log('[⣷] Ensuring demo accounts exist...');
  const admin = await ensureDemoUser(tx, DEMO_USERS.admin);
  const user = await ensureDemoUser(tx, DEMO_USERS.user);

  if (!admin || !user) {
    throw new Error('Failed to prepare demo users');
  }

  console.log('[⣷] Ensuring test accounts exist...');
  for (const account of Object.values(TEST_ACCOUNTS)) {
    await ensureDemoUser(tx, account);
  }

  const demoMaps = buildDemoMaps({
    adminId: admin.id,
    adminName: admin.name,
    userId: user.id,
    userName: user.name,
  });
  const demoMemberships = buildDemoMemberships({
    adminId: admin.id,
    userId: user.id,
  });

  console.log('[⣷] Ensuring dashboard demo maps exist...');
  for (const demoMap of demoMaps) {
    await tx
      .insert(schema.map)
      .values(demoMap)
      .onConflictDoUpdate({
        target: schema.map.id,
        set: {
          ownerId: demoMap.ownerId,
          name: demoMap.name,
          width: demoMap.width,
          height: demoMap.height,
          chunkSize: demoMap.chunkSize,
        },
      });
  }

  console.log('[⣷] Ensuring demo memberships exist...');
  for (const membership of demoMemberships) {
    await tx
      .insert(schema.mapMember)
      .values(membership)
      .onConflictDoUpdate({
        target: [schema.mapMember.mapId, schema.mapMember.userId],
        set: {
          role: membership.role,
        },
      });
  }

  const adminOwned = await tx.$count(
    schema.map,
    eq(schema.map.ownerId, admin.id)
  );
  const userOwned = await tx.$count(
    schema.map,
    eq(schema.map.ownerId, user.id)
  );

  console.log(
    `[✓] Demo data ready: admin owns ${adminOwned} maps, user owns ${userOwned} maps.`
  );
});

console.log('[✓] Seed script completed successfully!');

process.exit();
