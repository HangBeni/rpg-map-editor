import { hash } from 'argon2';
import { eq } from 'drizzle-orm';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ulid } from 'ulidx';

import { db } from '@/db';
import * as schema from '@/db/schema';
import { formatS3Url, listObjectKeys, putObject } from '@/storage/minio';

type SeedTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const DEMO_USERS = {
  admin: {
    name: 'Admin',
    email: 'admin@justsapit.hu',
    role: 'admin' as const,
    password: 'admin-password',
  },
  user: {
    name: 'User',
    email: 'user@justsapit.hu',
    role: 'user' as const,
    password: 'user-password',
  },
};

const ensureDemoUser = async (
  tx: SeedTx,
  input: (typeof DEMO_USERS)[keyof typeof DEMO_USERS]
) => {
  const existing = await tx.query.user.findFirst({
    where: (table, { eq: userEq }) => userEq(table.email, input.email),
  });

  const user = existing
    ? existing
    : (
        await tx
          .insert(schema.user)
          .values({
            name: input.name,
            username: input.email.split('@')[0],
            displayUsername: input.name,
            email: input.email,
            emailVerified: true,
            role: input.role,
          })
          .returning()
      )[0];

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

/**
 * Demo tile textures live in the repo's `assets/` directory. When the bucket's `tiles/`
 * folder is empty, every image in this directory is uploaded there and
 * recorded as an `asset` + `tile_definition` row so the tile library has
 * texture tiles to use.
 */
const TILE_ASSETS_DIR = path.join(import.meta.dir, 'assets');

const TILE_ASSET_MIME_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const TILE_SEED_STYLES: Record<string, { category: string; color: string }> = {
  brick: { category: 'structures', color: '#9c4a3a' },
  dirt: { category: 'terrain', color: '#8b5e3c' },
  forest: { category: 'nature', color: '#2f6b3a' },
  grass: { category: 'terrain', color: '#4f8f5d' },
  lava: { category: 'terrain', color: '#c0392b' },
  road: { category: 'roads', color: '#6b6f76' },
  sand: { category: 'terrain', color: '#d9c58b' },
  snow: { category: 'terrain', color: '#e8edf2' },
  stone: { category: 'terrain', color: '#7d7f85' },
  water: { category: 'water', color: '#3f6fb5' },
};

const seedTileAssets = async (owners: string[]) => {
  const assetOwner = owners[0];
  if (!assetOwner) return;
  console.log('[⣷] Checking bucket for tile assets...');
  const existing = await listObjectKeys('tiles/');
  if (existing.length > 0) {
    console.log(
      `[✓] Bucket already has ${existing.length} tile assets, skipping seed.`
    );
    return;
  }

  let entries: string[];
  try {
    entries = await readdir(TILE_ASSETS_DIR);
  } catch {
    console.log(`[!] ${TILE_ASSETS_DIR} not found, skipping tile asset seed.`);
    return;
  }

  const files = entries
    .filter((name) => {
      const ext = name.split('.').pop()?.toLowerCase() ?? '';
      return ext in TILE_ASSET_MIME_TYPES;
    })
    .sort();

  if (files.length === 0) {
    console.log(
      `[!] No image files in ${TILE_ASSETS_DIR}, skipping tile asset seed.`
    );
    return;
  }

  for (const name of files) {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    const mimeType = TILE_ASSET_MIME_TYPES[ext];
    if (!mimeType) continue;
    const base = path.basename(name, path.extname(name));
    const style = TILE_SEED_STYLES[base.toLowerCase()] ?? {
      category: 'terrain',
      color: '#888888',
    };
    const body = await readFile(path.join(TILE_ASSETS_DIR, name));
    const id = ulid();
    const key = `tiles/${id}.${ext}`;
    await putObject(key, body, mimeType);
    await db.insert(schema.asset).values({
      id,
      type: 'image',
      url: formatS3Url(key),
      mimeType,
      createdBy: assetOwner,
    });
    for (const owner of owners) {
      await db.insert(schema.tileDefinition).values({
        name: base.charAt(0).toUpperCase() + base.slice(1),
        assetId: id,
        category: style.category,
        color: style.color,
        createdBy: owner,
      });
    }
    console.log(`[✓] Seeded tile ${style.category}/${base} → ${key}`);
  }
  console.log(`[✓] Seeded ${files.length} tile assets into tiles/`);
};

let adminId: string | undefined;
let userId: string | undefined;

await db.transaction(async (tx) => {
  console.log('[⣷] Ensuring demo accounts exist...');
  const admin = await ensureDemoUser(tx, DEMO_USERS.admin);
  const user = await ensureDemoUser(tx, DEMO_USERS.user);

  if (!admin || !user) {
    throw new Error('Failed to prepare demo users');
  }

  adminId = admin.id;
  userId = user.id;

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

try {
  if (adminId && userId) {
    await seedTileAssets([adminId, userId]);
  }
} catch (error) {
  console.warn('[!] Tile asset seed failed (storage unreachable?):', error);
}
console.log('[✓] Seed script completed successfully!');

process.exit();
