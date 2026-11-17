# Realtime validation

Manual checks for PostgreSQL notifications, collection sync and subscription presence.
This checklist does not record passing results.
The affected modules and design decisions are listed in
[`realtime-inventory.md`](realtime-inventory.md).

## Realtime flow

1. Database triggers in migrations `0032` and `0039` publish channel names and
   optional row keys; they never publish row contents.
2. `src/server/collection-sync-listener.ts` receives PostgreSQL notifications
   and publishes validated events to `src/server/collection-sync.ts`.
3. The tRPC subscriptions in `sync.ts` and `session-screen.ts` filter events,
   check access, and maintain process-local presence. A reset requests a fresh
   snapshot after connecting or recovering the PostgreSQL listener.
4. The client mounts subscriptions with `useSubscription`.
   `src/collections/sync.ts` maps events to authorized collection refreshes and
   query invalidations. Token and note keys allow row refreshes; a missing key
   refreshes the collection. Session-screen data has its own player-facing query.

Template locks, field indicators, session presence counts, and shared-audio
readiness all depend on the same single-process presence store. A second server
process would need a shared presence and lock design before it could be used.

Run the focused regression checks with `bun test src/tests`.
Run `bun test ./src/tests/transport/websocket.probe.ts` separately to verify
WebSocket cancellation, session revocation and cleanup during subscription setup.
Run `bun test ./src/tests/transport/auth-websocket.probe.ts` separately to test
real Better Auth session cookies and sign-out with an in-memory auth adapter;
it checks that socket validation does not renew the session and that sign-out
removes a real tRPC sync subscription's presence. Map access is mocked; it does
not use the app's PostgreSQL adapter or a browser.
Run `bun test ./src/tests/transport/listener.probe.ts` separately to check that
listener readiness clears on stop; it uses a stub PostgreSQL client.
The in-process subscription tests use controlled access roles; they do not test
real authentication, PostgreSQL delivery, WebSockets, or browser rendering.
To test PostgreSQL delivery, feature notification channels, the note collection
path, and template-lock role changes, use a disposable, migrated database whose
name ends in `_test`. Run each test in a separate process:

```sh
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-listener.test.ts
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-channels.test.ts
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-realtime.test.ts
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-audio.test.ts
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-tokens.test.ts
REALTIME_TEST_DATABASE_URL='<test database connection string>' bun test src/tests/server/postgres-map-features.test.ts
```

These checks reject cached application database configuration if either the
pooled or direct connection differs from `REALTIME_TEST_DATABASE_URL`. Keep
`REALTIME_TEST_DATABASE_URL` unset when running the full test suite; the database
checks use module mocks and are intended to run separately.

The realtime test connects the database listener, the actual WebSocket adapter
and tRPC WebSocket client, and the note collection. It also checks template
lock events and session map changes, including access changes while the listener
starts. Its socket is in-process and authentication is mocked; it does not test
a browser, network or proxy.
The audio test uses PostgreSQL and in-process tRPC clients to check per-tab
readiness, disconnects, stale acknowledgements and force start. Media URL
resolution is mocked; it does not play audio.
The token test uses the real token router and TanStack collection to check
notification refreshes, optimistic moves, stale versions, visibility changes,
note visibility, access revocation, and player ownership in play sessions. Its
tRPC transport is in-process. It invokes the same cache cleanup used by the
subscription hook; the mounted UI still needs the manual permission check below.
The map-feature test follows fog, chunk and build-plan changes through active
TanStack Query observers and checks player access filtering. Its tRPC transport
is also in-process.

Run the in-process note collection benchmark with
`bun run src/tests/benchmarks/collection-refresh.ts`. It compares keyed and full
refreshes for 500 notes; it excludes database, network, and browser costs.
With the disposable test database, run
`REALTIME_TEST_DATABASE_URL='<test database connection string>' bun run src/tests/benchmarks/postgres-notify.ts`
to measure PostgreSQL notification delivery to the application listener.
Run `REALTIME_TEST_DATABASE_URL='<test database connection string>' bun run src/tests/benchmarks/template-lock.ts`
to measure 100 two-editor lock races through real access checks and in-process
tRPC subscriptions. Each round checks that one editor wins and the peer observes
the lock. This excludes WebSockets, network, browser rendering and real authentication.
Migration `0040_template_version` must be applied before deploying this code;
it adds a template version, increments it on every template update, and restores
the keyless template notification function if an older local version of `0039`
was applied. Older clients that do not send an expected version remain compatible
but do not have stale-draft protection.

## Setup

1. Run `bun install --frozen-lockfile`, then `bun run db:migrate` against your local database.
2. If you already applied an earlier version of `0040` that did not restore the
   keyless template function, reapply `0039` with your normal PostgreSQL
   connection arguments:

   ```sh
   psql -v ON_ERROR_STOP=1 --single-transaction -f migrations/0039_template_notifications.sql
   ```

3. Restart your existing development server to load the listener and WebSocket changes.
4. Run `bun run check:type` and `bun run lint`.

## Two-account checks

- **Collections:** As GM and player, create/edit/move/resize/lend/delete tokens and
  create/edit/delete notes. Both views must converge. Ordinary edits should fetch
  affected token and note IDs through their `listForMap` with `ids`, without a
  full collection reload. A coalesced batch over 1,000 distinct keys uses a full
  refresh instead of sending an oversized keyed request.
- **Optimistic writes:** Delay WebSocket delivery; successful edits must still settle.
  Reject a write or submit a stale token version; the optimistic change must roll back.
  Delay row/snapshot reads and confirm neither client settles on stale data.
- **Dependent views:** Edit tiles, templates, chunks, bounds/background, fog, build
  plans and GM helpers/cues. Check remote views, map bounds and template references.
  Movement should refresh references only when hidden fog affects visibility.
- **Bill of materials concurrency:** This is the physical build plan for a map,
  not a token template. Open the same session map as two GMs and select **Bill of
  materials** in each map editor's toolbar. In the first editor, change the scale
  (mm / cell) and leave it unsaved. In the second editor, change the scale to a
  different value and save. The first editor must keep its unsaved value, show
  **Plan changed. Reopen before saving.**, and disable **Save changes**. Close it,
  discard the draft, and reopen it to see the second editor's saved value. Repeat
  with the first editor disconnected before the second saves, then reconnect it.
- **Permissions:** Change visibility, sharing and session roles; revoke access.
  Unreadable rows must disappear, further reads/writes must fail, and revoked
  subscriptions must close. Switching maps/accounts must not retain old data.
  Separately, revoke the login session while its WebSocket is open. Its
  subscriptions and presence must close after the next 15-second session check,
  including while subscription events are arriving. A failed or stalled
  authentication check also closes the socket.
- **Sessions:** Start/add/switch maps, change tile visibility, invite/revoke members
  and expire/delete a test session. Verify discovery, session details and the
  session screen. Activity touches must not force token/note snapshots.
- **Presence:** Two tabs for one user count once; closing one keeps that user present.
  Session counts deduplicate across maps. Navigation, revocation and disconnect
  remove registrations. Silent peers expire about 45 seconds after opening or
  their last incoming message; reconnecting restores presence. No HTTP presence
  pings remain.
- **Template editing:** Open the same template as two editors. Start editing at
  nearly the same time: only one should acquire the lock. The other must keep
  their draft visible but be unable to save until they reload and discard it.
  Returning the losing draft to its original values must not unlock it without
  a reload while it still refers to the same saved version.
  Repeat with a dirty draft disconnected while the other editor saves, then
  reconnect; the older draft must not overwrite the saved version. Also edit
  the template in two tabs signed into the same account: after one saves, the
  other tab's stale draft must remain visible and its save must be rejected.
- **Transport:** Expect one shared `/api/trpc/ws` socket per tab, with HTTP queries
  and mutations. Leaving pages stops their subscriptions. Reject unauthenticated
  subscriptions and malformed messages. The WebSocket origin
  must match `BETTER_AUTH_URL`; missing or different origins are rejected.
- **Recovery:** Disconnect a browser, edit/delete rows elsewhere, then reconnect.
  Snapshots must converge. Terminate the specific `rpg-collection-sync` database
  listener; after its retry, connected editors and the session screen must refresh.
  Persistent refresh failures must show a working reconnect action. If the
  session-screen subscription ends or fails, its Reconnect button must restart it.
- **Database delivery:** With `LISTEN collection_changed` in another SQL session,
  verify hints arrive only after commit, never after rollback, and contain only
  channel/key. With two application processes, verify persisted changes reach both.
- **Template notifications:** Update multiple templates or template members in one
  transaction and check that only one keyless `tokenTemplateList` hint is delivered.
  After a failed template refresh, an unrelated update must not clear the warning;
  reconnect and confirm that a successful full refresh clears it.

## Limits

Presence is process-local. Notifications have no durable replay; reconnects reload
current state. External SQL writers must maintain versions, bounds and session
activity themselves. Row triggers do not cover `TRUNCATE`.
Template editing is announced after a form becomes dirty. The server grants the
first editing lock and rejects another user's request. If the saved template has
changed since the draft was opened, current clients require a reload; the draft
stays visible until the user chooses to discard it. Locks are per user, so two
tabs signed into the same account can both edit; the version check rejects the
second stale save.

## Shared audio

- Ensure migrations are applied and restart the existing server before checking playback.
- Queue audio as GM. Only player browsers must enable session audio; GM/owner browsers are excluded
  from the gate and attempt playback automatically. With no players, audio starts immediately.
  Two tabs require two acknowledgements. Closing an unready tab removes its gate.
- Use Force start while one player is blocked. Ready clients should play; blocked
  browsers still require a user click because force cannot bypass autoplay policy.
- Check pause/resume, Restart, and the playback-position slider with two accounts.
  Both should follow the server position; seek while paused should remain paused.
- Switch maps, revoke access, reconnect and replace a waiting cue. Stale readiness
  must not start a replacement cue. Check the session screen as well.
- Readiness shares presence's process-local scope; use one server process for this
  gate.
