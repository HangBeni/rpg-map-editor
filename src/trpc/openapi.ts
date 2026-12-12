import type { AnyProcedure, AnyRouter } from '@trpc/server';
import { generateOpenApiDocument } from 'trpc-to-openapi';
import { z } from 'zod';

import { appRouter } from '@/trpc/routers';

// tRPC v11 leaves `_def.output` undefined unless a procedure calls
// `.output()` explicitly, and trpc-to-openapi v3 throws
// "Output parser expects a Zod validator" when it's missing. So we work on a
// patched copy of the router (this module only; the real router and its
// tRPC runtime behavior stay untouched) with:
//  - `z.void()` as a placeholder for missing output parsers,
//  - Zod wrappers trpc-to-openapi can't read peeled off of query params
//    (`.catch()` and `.nonoptional()` are unwrapped; `.default()` is rebuilt
//    with the same default, since plain defaults are readable),
//  - array params whose element isn't a plain scalar dropped from the spec
//    (the tRPC route keeps full support),
//  - procedures with a bare scalar/union input (no object body) excluded
//    from the spec and listed in `x-excluded-routes` so ocli knows they're
//    tRPC-only.
// The patched procedures are rebuilt as new objects; the original
// `appRouter` values are never mutated.

type ZodLike = {
  _zod?: {
    def?: {
      type?: string;
      innerType?: unknown;
      element?: unknown;
      defaultValue?: unknown;
    };
  };
  shape?: Record<string, unknown>;
  default?: (value: unknown) => unknown;
};

function kind(schema: unknown): string | undefined {
  return (schema as ZodLike)?._zod?.def?.type;
}

function peelUnreadable(schema: unknown): unknown {
  const def = (schema as ZodLike)?._zod?.def;
  if (!def) return schema;
  if (def.type === 'catch' || def.type === 'nonoptional') {
    return peelUnreadable(def.innerType);
  }
  if (def.type === 'default') {
    const inner = peelUnreadable(def.innerType) as ZodLike | null;
    return inner === null
      ? null
      : inner.default
        ? inner.default(def.defaultValue)
        : inner;
  }
  if (def.type === 'array') {
    // trpc-to-openapi can only spec array params whose element is a plain
    // scalar. Object-valued arrays (e.g. table sorting) come out of the
    // spec; the tRPC route keeps full support.
    const element = peelUnreadable(def.element);
    const elementKind = kind(element);
    if (
      element === null ||
      elementKind === 'object' ||
      elementKind === 'union' ||
      elementKind === 'record' ||
      elementKind === 'transform' ||
      elementKind === 'pipe'
    ) {
      return null;
    }
    return schema;
  }
  return schema;
}

function unwrapInputSchema(schema: unknown): unknown {
  if (kind(schema) !== 'object') return schema;
  const entries = Object.entries((schema as ZodLike).shape ?? {})
    .map(([key, value]) => [key, peelUnreadable(value)] as const)
    .filter((entry): entry is readonly [string, unknown] => entry[1] !== null);
  return z.object(Object.fromEntries(entries));
}

const VOID_LIKE = new Set(['void', 'undefined', 'never']);

function withVoidOutput(p: AnyProcedure): AnyProcedure {
  const def = p._def as unknown as Record<string, unknown>;
  const rawInputs = def.inputs as unknown[] | undefined;
  const inputs = Array.isArray(rawInputs)
    ? rawInputs.map(unwrapInputSchema)
    : rawInputs;
  const lastInput = Array.isArray(inputs) ? inputs.at(-1) : undefined;
  const lastKind = kind(lastInput);
  // A bare scalar/union input has no object request body to spec, and the
  // REST adapter can't invoke it either. Drop the OpenAPI meta on the copy
  // only (the original procedure object must stay untouched); the tRPC
  // route is unaffected.
  const originalMeta = def.meta as Record<string, unknown> | undefined;
  const meta =
    originalMeta?.openapi &&
    lastInput !== undefined &&
    lastKind !== 'object' &&
    !VOID_LIKE.has(lastKind ?? '')
      ? { ...originalMeta, openapi: undefined }
      : (originalMeta ?? {});
  const fn = ((...args: unknown[]) =>
    (p as unknown as (...a: unknown[]) => unknown)(...args)) as AnyProcedure;
  Object.defineProperties(fn, Object.getOwnPropertyDescriptors(p));
  (fn as unknown as { _def: Record<string, unknown> })._def = {
    ...def,
    inputs,
    output: def.output ?? z.void(),
    meta,
  };
  return fn;
}

function patchRouter(r: AnyRouter): AnyRouter {
  const { ...rest } = r;
  const procedures: Record<string, AnyProcedure> = {};
  for (const [key, proc] of Object.entries(r._def.procedures ?? {})) {
    procedures[key] = withVoidOutput(proc as AnyProcedure);
  }
  return {
    ...rest,
    _def: {
      ...(r._def as unknown as Record<string, unknown>),
      procedures,
      lazy: {},
    },
  } as unknown as AnyRouter;
}

export const openApiRouter = patchRouter(appRouter);

/**
 * Builds the Realm Forge OpenAPI 3.1 spec from the app router.
 * Routes that can't be expressed in the spec (bare-scalar inputs) are
 * listed in `x-excluded-routes` so ocli knows they're tRPC-only.
 */
/**
 * One-line descriptions for the most important endpoints, keyed by
 * "METHOD /path". Applied to the generated spec so the Scalar docs page
 * shows what each endpoint does.
 */
const DESCRIPTIONS: Record<string, string> = {
  // Map
  'GET /map/list':
    'Lists maps visible to the current user. Supports name search, a visibility filter, sorting, and cursor pagination.',
  'POST /map/insert': 'Creates a new empty map.',
  'POST /map/rename': 'Changes the name of a map the user can edit.',
  'POST /map/clone': 'Duplicates a map.',
  'POST /map/delete': 'Deletes a map and all of its content.',
  'POST /map/share':
    'Grants viewer, player, or GM access to a map for up to 100 users.',
  'POST /map/revoke-share': "Revokes a user's access to a map.",
  'POST /map/paint-tiles':
    "Applies a batch of paint or erase strokes to a map's tile grid.",
  'POST /map/set-background': "Sets a map's background texture.",
  'POST /map/set-bounds': "Sets a map's grid bounds.",
  'GET /map/get-chunks':
    'Returns the painted tile chunks inside a viewport rectangle. Re-call when a sync.listen broadcast says the region changed.',
  'POST /map/save-fog-group':
    'Creates or updates a fog-of-war group that hides a set of cells.',
  'POST /map/reveal-fog-group': 'Reveals a fog-of-war group.',
  'POST /map/delete-fog-group': 'Deletes a fog-of-war group.',
  // Tokens
  'GET /token/list-for-map': 'Lists tokens placed on a map.',
  'POST /token/create': 'Places a token on a map from a token template.',
  'POST /token/update': "Updates a token's fields.",
  'POST /token/delete': 'Removes a token from a map.',
  'POST /token/move-many':
    'Moves multiple tokens in a single call, guarded by an expected map id.',
  // Notes
  'GET /note/list-for-map': 'Lists notes on a map, filtered by visibility.',
  'POST /note/create': 'Creates a note anchored to a cell on the map.',
  'POST /note/update': "Updates a note's body, position, or visibility.",
  'POST /note/delete': 'Deletes a note.',
  // Game sessions
  'GET /game-session/list':
    'Lists the game sessions the current user belongs to.',
  'GET /game-session/get': 'Gets a session with its members and maps.',
  'POST /game-session/invite':
    'Invites up to 30 users to a session with a role.',
  'POST /game-session/join-as-guest':
    'Joins a session as a named guest when guest access is allowed.',
  'POST /game-session/set-guest-access':
    'Turns guest joining for a session on or off.',
  'POST /game-session/start': 'Starts a new session from a source map.',
  'POST /game-session/add-map': 'Adds a map to a session.',
  'POST /game-session/switch-map': "Switches the session's current map.",
  'POST /game-session/set-tile-visibility':
    'Turns the tile art on the session screen on or off.',
  'POST /game-session/set-role': "Changes a session member's role.",
  'POST /game-session/revoke': 'Removes a member from a session.',
  'POST /game-session/delete': 'Deletes a session.',
  // Session screen
  'GET /session-screen/get-state':
    'One consistent snapshot of the session screen: current map, visible tokens, notes, and fog.',
  'GET /session-screen/get-chunks':
    "Returns the tile chunks of the session's current map for a viewport rectangle.",
  'POST /session-screen/move-token':
    "Moves a player's token on the session's active map.",
  // Users
  'GET /user/me': "The current user's profile.",
  'GET /user/search': 'Searches users by name or username.',
  'GET /user/get-by-ids': 'Fetches profiles for a list of user ids.',
  'GET /user/username-availability': 'Checks whether a username is free.',
  'POST /user/update-name': "Updates the user's display name.",
  'POST /user/update-username': "Changes the user's username.",
  'POST /user/sign-out-guest': 'Signs a guest session out.',
  // Tile definitions
  'GET /tile-definition/list': "Lists the user's tile library.",
  'POST /tile-definition/create': 'Creates a new tile definition.',
  'POST /tile-definition/update': "Updates a tile definition's fields.",
  'POST /tile-definition/delete': 'Deletes a tile definition.',
  'POST /tile-definition/set-access':
    "Sets a tile definition's access to public or private.",
  'GET /tile-definition/shared-with':
    'Lists the users a tile definition is shared with.',
  // Token templates
  'GET /token-template/list': 'Lists token templates the user can use.',
  'GET /token-template/get-by-id': 'Gets a single token template.',
  'GET /token-template/get-all-with-categories':
    'The full token template library, grouped by category.',
  'POST /token-template/upsert': 'Creates or updates a token template.',
  'GET /token-template/catalog-index':
    'Lists monsters (including NPCs) or items from the 5e SRD catalog.',
  'GET /token-template/catalog-entry':
    'Gets one 5e SRD catalog entry as importable JSON with its portrait URL when available.',
  'POST /token-template/import-json':
    'Creates private token templates from 5etools, Foundry D&D5e or catalog JSON. Optional icon asset IDs match the accepted entries by order. Resend the same JSON and request ID to retry.',
  'POST /token-template/delete': 'Deletes a token template.',
  'POST /token-template/share': 'Shares a token template with users.',
  // Assets
  'GET /asset/list': "Lists the user's uploaded assets.",
  'GET /asset/get-url':
    'Gets a fresh presigned URL (one hour) for an uploaded asset.',
  'POST /asset/remove': 'Deletes an uploaded asset and its stored object.',
  // GM helper notes
  'GET /gm-helper-note/list-for-map': 'Lists GM helper notes on a map.',
  'POST /gm-helper-note/create': 'Creates a GM helper note.',
  'POST /gm-helper-note/update': 'Updates a GM helper note.',
  'POST /gm-helper-note/delete': 'Deletes a GM helper note.',
  // GM session cues
  'GET /gm-session-cue/get-state':
    'The current GM presentation cue state of a session.',
  'POST /gm-session-cue/show-text':
    'Queues a text (reading) cue for the session screen.',
  'POST /gm-session-cue/show-image':
    'Queues an image cue for the session screen.',
  'POST /gm-session-cue/play-audio': 'Queues an audio cue for the session.',
  // Build plan (bill of materials)
  'GET /bill-of-materials/get':
    "Gets a map's build plan (regions and pieces) and its model assets.",
  'POST /bill-of-materials/search':
    "Lists the user's maps with their saved BOM, ranked by how well their building blocks match the search parts.",
  'GET /bill-of-materials/preview':
    "Previews a map's build plan from the raw tile data.",
  'POST /bill-of-materials/save': "Saves a map's build plan.",
  'GET /bill-of-materials/suggest':
    "Generates suggestions for a map's build plan.",
  // Sync
  'POST /sync/set-template-editing':
    'Claims or releases the single-editor lock on a token template, with optimistic versioning.',
};

export function buildOpenApiDocument() {
  const doc = generateOpenApiDocument(openApiRouter, {
    title: 'Realm Forge',
    version: '1.0.0',
    baseUrl: 'http://localhost:3000',
  });

  const paths = (doc.paths ?? {}) as Record<
    string,
    Record<string, { description?: string }>
  >;
  for (const [path, item] of Object.entries(paths)) {
    for (const method of Object.keys(item)) {
      const text = DESCRIPTIONS[`${method.toUpperCase()} ${path}`];
      if (!text) continue;
      const op = item[method];
      if (op) op.description = text;
    }
  }

  const excluded = new Set<string>();
  const procedures = (appRouter._def.procedures ?? {}) as Record<
    string,
    unknown
  >;
  for (const [name, proc] of Object.entries(procedures)) {
    const p = proc as unknown as AnyProcedure;
    const meta = (p._def as { meta?: { openapi?: { path?: string } } })?.meta;
    if (!meta?.openapi?.path) continue;
    const patched = openApiRouter._def.procedures[
      name
    ] as unknown as AnyProcedure;
    const patchedMeta = (patched._def as { meta?: { openapi?: unknown } })
      ?.meta;
    if (p._def.type === 'subscription' || !patchedMeta?.openapi) {
      excluded.add(meta.openapi.path);
    }
  }
  return { ...doc, 'x-excluded-routes': Array.from(excluded).sort() };
}
