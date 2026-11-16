# Realtime validation

Manual checks for PostgreSQL notifications, collection sync and subscription presence.
This checklist does not record passing results.

Run the focused regression checks with `bun test src/tests`.
Migration `0039_template_notifications` includes the keyless notification function.
If an earlier version of 0039 was already applied, Drizzle will not rerun it.

## Setup

1. Run `bun install --frozen-lockfile`, then `bun run db:migrate` against your local database.
2. If an earlier migration `0032` is already applied, reapply the revised SQL explicitly
   with your normal PostgreSQL connection arguments:

   ```sh
   psql -v ON_ERROR_STOP=1 --single-transaction -f migrations/0032_token_instance_notifications.sql
   ```

3. Restart your existing development server to load the listener and WebSocket changes.
4. Run `bun run check:type` and `bun run lint`.

## Two-account checks

- **Collections:** As GM and player, create/edit/move/resize/lend/delete tokens and
  create/edit/delete notes. Both views must converge. Ordinary edits should fetch
  affected token IDs through `token.listForMap` with `ids`, and note IDs through
  `note.getForMap`, without a full collection reload.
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
- **Sessions:** Start/add/switch maps, change tile visibility, invite/revoke members
  and expire/delete a test session. Verify discovery, session details and the
  session screen. Activity touches must not force token/note snapshots.
- **Presence:** Two tabs for one user count once; closing one keeps that user present.
  Session counts deduplicate across maps. Navigation, revocation and disconnect
  remove registrations. Silent peers expire about 45 seconds after their last
  incoming message; reconnecting restores presence. No HTTP presence pings remain.
- **Transport:** Expect one shared `/api/trpc/ws` socket per tab, with HTTP queries
  and mutations. Leaving pages stops their subscriptions. Reject unauthenticated
  subscriptions, malformed messages and socket mutations.
- **Recovery:** Disconnect a browser, edit/delete rows elsewhere, then reconnect.
  Snapshots must converge. Terminate the specific `rpg-collection-sync` database
  listener; after its retry, connected editors and the session screen must refresh.
  Persistent refresh failures must show a working reconnect action.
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

## Shared audio

- Reapply migration `0032` if already applied; the cue status constraint now permits
  `waiting`. Restart the existing server before checking playback.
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
