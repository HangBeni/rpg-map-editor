# Complete Feature Integration Weekly Breakdown

This plan turns the milestone roadmap into a **34-week execution schedule** starting on **2026-03-16**. It keeps the editor-first release intact while making the session model explicit enough for reconnect, per-player visibility, and later online play.

## Planning assumptions

- Release 1 target: end of **Week 30** for Milestones 1-10.
- Release 2 target: end of **Week 34** for Milestone 11.
- Hard rule: do **not** start remote live-sync multiplayer work before Play Mode v1 is stable.
- Hard rule: every schema change ships with migrations, backfills, rollback notes, and typed contracts.
- Hard rule: every new user-facing string goes through i18n.
- Hard rule: do **not** trust a raw `game_session_id` from the browser for reconnect or permissions. Use an opaque browser-session cookie plus server-side lookup.

## Session and permission design note

- Recommended approach: issue one **opaque, HttpOnly browser-session cookie** per joined browser and map it server-side to `game_browser_session -> game_participant -> game_session`.
- If the player is signed in, bind the browser session to the auth `session.id` as an additional ABAC input.
- If the player is a guest, bind the browser session to a guest participant record plus a rotating reconnect secret.
- ABAC checks for play mode should evaluate: `auth session`, `game participant role`, `session state`, `map membership`, and `browser-session validity`.
- This is safer than storing `game_session_id` directly in a cookie because it prevents simple client-side tampering and makes revoke/expire/rotate flows straightforward.

## Always-on checklist

- [ ] Keep the ABAC matrix current for owner, GM, player, viewer, guest-player, observer, and public-gallery access.
- [ ] Model play-mode permissions from `auth session + participant role + browser-session state`; never from client-provided IDs alone.
- [ ] Add integration coverage for every new route, API, realtime event, and role-sensitive flow before marking the week complete.
- [ ] Keep editor, play mode, generator, physical-build, and discovery features reading the same canonical tile/token/fog schemas.
- [ ] Emit audit/event-log records for session joins, reconnects, fog changes, reveals, role changes, and sensitive content access.
- [ ] Update docs, screenshots, seed/demo content, and rollout notes as features stabilize.
- [ ] Keep feature flags around risky work: discovery publication, generator, and Gameplay v2 online sessions.

## Milestone to week map

| Weeks                            | Milestone    | Target outcome                                   |
| -------------------------------- | ------------ | ------------------------------------------------ |
| 1-3 (2026-03-16 to 2026-04-05)   | Milestone 1  | Product shell, typed domain model, and ABAC      |
| 4-7 (2026-04-06 to 2026-05-03)   | Milestone 2  | Manual map editor MVP                            |
| 8-10 (2026-05-04 to 2026-05-24)  | Milestone 3  | Collections, levels, and map reuse flows         |
| 11-13 (2026-05-25 to 2026-06-14) | Milestone 4  | Asset/token library and material-ready metadata  |
| 14-16 (2026-06-15 to 2026-07-05) | Milestone 5  | Public browsing and discovery                    |
| 17-20 (2026-07-06 to 2026-08-02) | Milestone 6  | IRL-to-online and online-to-IRL interoperability |
| 21-23 (2026-08-03 to 2026-08-23) | Milestone 7  | Play mode v1 with reconnectable browser sessions |
| 24-25 (2026-08-24 to 2026-09-06) | Milestone 8  | Profile, onboarding, i18n, responsive coverage   |
| 26-27 (2026-09-07 to 2026-09-20) | Milestone 9  | Generator integration                            |
| 28-30 (2026-09-21 to 2026-10-11) | Milestone 10 | Hardening and release readiness                  |
| 31-34 (2026-10-12 to 2026-11-08) | Milestone 11 | Gameplay v2 online multiplayer                   |

## Weekly breakdown

### Week 1 (2026-03-16 to 2026-03-22) — Architecture lock for the editor-first product shell

**Milestone:** Milestone 1  
**Primary outcome:** Lock the route map, domain boundaries, and ABAC model so later feature work lands on stable foundations.

**Checklist**

- [ ] Audit the current repo against the target surfaces: home, dashboard, editor, galleries, profile, and play mode.
- [ ] Define the canonical route contract and navigation model for each first-class surface.
- [ ] Write the initial ABAC matrix for owner, GM, player, viewer, guest-player, observer, and public-gallery access.
- [ ] Identify which play-mode checks depend on auth session, participant role, browser session, or map membership.

**Technical requirements**

- [ ] Produce an architecture note that defines route ownership, API ownership, and the policy-evaluation boundary.
- [ ] Define a typed permission-evaluation input model so frontend and backend use the same role names and session concepts.

**Exit gate**

- [ ] A single source-of-truth route map exists and is referenced by frontend and backend work.
- [ ] The ABAC matrix includes play-mode-specific inputs instead of only static user roles.
- [ ] No protected route is merged until its policy owner is named.
- [ ] Architecture decisions are documented well enough to unblock Week 2 schema work.

### Week 2 (2026-03-23 to 2026-03-29) — Schema work, typed entities, and backfill planning

**Milestone:** Milestone 1  
**Primary outcome:** Get the database and shared types ready for later UI/API work, including reconnectable game sessions.

**Checklist**

- [ ] Add migrations for `map_collection`, `map_level_link`, `game_session`, `game_participant`, `game_browser_session`, `game_participant_view`, and `game_fog_chunk`.
- [ ] Extend `map` with publication state, discovery metadata, and collection linkage.
- [ ] Formalize editor/display sub-shapes that are currently buried in loose `metadata` into typed interfaces and persisted payload contracts.
- [ ] Write reversible backfill scripts and migration notes for existing maps, memberships, and metadata records.

**Technical requirements**

- [ ] Document the reconnect design: opaque browser-session cookie, server-side lookup, rotation, revoke, expiry, and guest-player handling.
- [ ] Ensure new types are shared across API, UI, and any future realtime transport contracts without `any` fallbacks.

**Exit gate**

- [ ] Migrations run cleanly up and down in local and CI environments.
- [ ] Existing data can be read after backfill without losing legacy metadata.
- [ ] The session schema supports ABAC inputs for participant role, browser session, and reconnect state.
- [ ] The cookie design does not depend on trusting a raw `game_session_id`.

### Week 3 (2026-03-30 to 2026-04-05) — Product shell routes, guards, and smoke-tested scaffolding

**Milestone:** Milestone 1  
**Primary outcome:** Ship the top-level app shell so the roadmap lands on real routes instead of temporary screens.

**Checklist**

- [ ] Implement the route surfaces and navigation shell for home, dashboard, editor, galleries, profile, and play mode entry.
- [ ] Add route guards and API policy checks that apply the approved ABAC matrix.
- [ ] Wire publication state and public-gallery visibility into listing/read endpoints.
- [ ] Create smoke tests for signed-in, signed-out, public, unauthorized, and stale-session navigation paths.

**Technical requirements**

- [ ] Introduce a shared guard helper so route-level and API-level permission decisions are driven from the same policy functions.
- [ ] Add observability for auth failures, policy denials, and missing-route regressions before the shell is considered complete.

**Exit gate**

- [ ] All first-class surfaces are reachable through the product shell.
- [ ] Unauthorized users are blocked consistently at both UI and API layers.
- [ ] Public content is readable only through the intended gallery surfaces.
- [ ] Smoke tests cover at least one denied path per major surface.

### Week 4 (2026-04-06 to 2026-04-12) — Editor route foundation and interaction model

**Milestone:** Milestone 2  
**Primary outcome:** Stand up the editor shell around existing chunk, fog, token, note, asset, and template APIs.

**Checklist**

- [ ] Create the editor state model for active map, camera, zoom, selection, active layer, and dirty state.
- [ ] Implement zoom, pan, selection basics, and the first keyboard-shortcut framework.
- [ ] Add editor chrome for toolbars, layer switching, preview mode entry, and save status.
- [ ] Design the autosave state machine and unsaved-change handling before painting tools land.

**Technical requirements**

- [ ] Separate transient viewport state from persisted map state so autosave does not leak UI-only fields into map records.
- [ ] Add editor telemetry for load time, autosave duration, and client-side error capture.

**Exit gate**

- [ ] A map can be opened in the editor route and navigated reliably.
- [ ] Core editor interactions work without breaking existing persistence APIs.
- [ ] Shortcut bindings and autosave hooks are in place for later tools.
- [ ] Persisted payloads remain free of editor-only viewport state.

### Week 5 (2026-04-13 to 2026-04-19) — Tile schema formalization and layer-aware painting

**Milestone:** Milestone 2  
**Primary outcome:** Make tile editing the canonical path for manual map creation.

**Checklist**

- [ ] Formalize `map_chunk.tiles` into a stable tile schema shared by editor, generator, play mode, and physical export.
- [ ] Implement layer-aware paint and erase flows for tiles with chunk persistence.
- [ ] Add brush settings, keyboard shortcuts, and viewport feedback needed for fast manual editing.
- [ ] Validate that saved tile payloads rehydrate identically after reload.

**Technical requirements**

- [ ] Version the tile schema explicitly so future migrations can distinguish old and new chunk formats.
- [ ] Add deterministic serialization tests so identical chunk edits produce stable persisted payloads.

**Exit gate**

- [ ] Tile paint and erase persist correctly across chunk boundaries.
- [ ] Tile payloads are typed and reusable outside the editor.
- [ ] Reloading a painted map produces the same visual result without schema drift.
- [ ] Chunk payloads have a versioned contract with regression tests.

### Week 6 (2026-04-20 to 2026-04-26) — Manual structure editing and drag-and-drop object placement

**Milestone:** Milestone 2  
**Primary outcome:** Expand manual editing beyond floor tiles into playable structure and object placement.

**Checklist**

- [ ] Add manual editing flows for doors, walls, and paths.
- [ ] Implement drag-and-drop placement for props, furniture, and environment objects using the asset/template layer.
- [ ] Support move, select, delete, and basic snapping/placement constraints for placed objects.
- [ ] Keep persisted object payloads aligned with later generator and physical-build interoperability needs.

**Technical requirements**

- [ ] Define a typed placed-object payload with collision, anchor, and asset/template references instead of free-form metadata only.
- [ ] Add validation for out-of-bounds placement, invalid template references, and unsupported rotations.

**Exit gate**

- [ ] Structures and placed objects can be created, edited, and removed from the editor route.
- [ ] Placed objects survive reload and preview mode correctly.
- [ ] No object payload requires a special-case schema that would block later interoperability.
- [ ] Invalid placement payloads are rejected consistently in UI and API layers.

### Week 7 (2026-04-27 to 2026-05-03) — Tokens, notes, fog, preview mode, and recovery

**Milestone:** Milestone 2  
**Primary outcome:** Finish the manual editor MVP with gameplay-critical editing flows.

**Checklist**

- [ ] Add token placement/editing, note placement/editing, and fog-state editing workflows.
- [ ] Implement preview mode so creators can inspect the map without editor chrome.
- [ ] Finish autosave, restore-from-interruption, and unsaved-work recovery flows.
- [ ] Add regression tests for paint, erase, object placement, token edits, note visibility, and fog persistence.

**Technical requirements**

- [ ] Reuse the same visibility evaluator for preview mode that play mode will use later.
- [ ] Add explicit recovery-state snapshots so interrupted work can be resumed deterministically after refresh or crash.

**Exit gate**

- [ ] Interrupted work can be restored after refresh or crash without silent data loss.
- [ ] Preview mode reflects the same persisted map state the play surface will consume.
- [ ] Manual editor MVP is usable end-to-end for internal content creation.
- [ ] Note and fog visibility rules are stored in a way that later session logic can reuse.

### Week 8 (2026-05-04 to 2026-05-10) — Collections and world/location grouping foundations

**Milestone:** Milestone 3  
**Primary outcome:** Let users organize maps into first-class containers instead of flat ownership lists.

**Checklist**

- [ ] Implement collection/group CRUD flows and attach maps to collections.
- [ ] Add collection-aware navigation from the dashboard and collection detail surfaces.
- [ ] Show grouping metadata in map cards and route context where it improves navigation.
- [ ] Add access-control checks for shared collections and inherited visibility rules.

**Technical requirements**

- [ ] Model collection membership and inheritance rules explicitly so map access does not rely on implicit UI behavior.
- [ ] Add service-level tests for moving maps between collections, especially when visibility differs.

**Exit gate**

- [ ] Users can create, rename, delete, and browse collections without breaking existing map ownership flows.
- [ ] Maps can move into and out of collections safely.
- [ ] Collection navigation is discoverable from the dashboard.
- [ ] Collection inheritance rules are enforced the same way in list, detail, and launch flows.

### Week 9 (2026-05-11 to 2026-05-17) — Level links and cross-map navigation

**Milestone:** Milestone 3  
**Primary outcome:** Support multi-level spaces and linked navigation between maps.

**Checklist**

- [ ] Implement `map_level_link` APIs and editor UI for stairs, portals, and linked transitions.
- [ ] Add validation so broken links, circular mistakes, and deleted-target cases are handled gracefully.
- [ ] Expose linked-level context in map detail, editor, and future play/session launch surfaces.
- [ ] Test persistence and navigation for one-to-one and one-to-many map link cases.

**Technical requirements**

- [ ] Define the link payload so directionality, label, source cell, and target cell are explicit and portable.
- [ ] Add referential cleanup rules for deleted or unpublished targets.

**Exit gate**

- [ ] Creators can create and edit working level links between maps.
- [ ] Broken or missing targets fail safely instead of corrupting navigation.
- [ ] Linked-level metadata is available to both editor and play-mode consumers.
- [ ] Link cleanup and validation prevent orphaned navigation records.

### Week 10 (2026-05-18 to 2026-05-24) — Duplicate-from-gallery and collection-aware launch flows

**Milestone:** Milestone 3  
**Primary outcome:** Make reuse and organization a first-class part of the workflow.

**Checklist**

- [ ] Implement duplicate/copy-from-gallery into a personal collection as a primary action.
- [ ] Add collection-aware launch points from dashboard, editor, and play-mode entry flows.
- [ ] Create breadcrumbs or quick-switch navigation between collection, map, and linked-level contexts.
- [ ] Verify copied maps preserve required assets, notes, tokens, and metadata references safely.

**Technical requirements**

- [ ] Define copy semantics for publication state, ownership, asset references, and linked-map references.
- [ ] Add background validation for missing assets or invalid references in copied content.

**Exit gate**

- [ ] A gallery map can be duplicated directly into a chosen personal collection.
- [ ] Users can navigate from collection context to editor or play context without dead ends.
- [ ] Copied content preserves the expected editable state for the new owner.
- [ ] Copy flows produce deterministic ownership and publication outcomes.

### Week 11 (2026-05-25 to 2026-05-31) — Asset uploads and gallery-ready token/template flows

**Milestone:** Milestone 4  
**Primary outcome:** Turn existing asset/token APIs into a usable library experience.

**Checklist**

- [ ] Build upload, browse, and management flows for reusable assets.
- [ ] Create the first usable token gallery/template management screens.
- [ ] Add previews, metadata cards, and owner visibility cues for assets and templates.
- [ ] Make editor pickers consume the same library flows instead of one-off selectors.

**Technical requirements**

- [ ] Enforce media validation, MIME checks, and storage metadata normalization at upload time.
- [ ] Separate asset identity from presentation-only gallery metadata so later reuse stays stable.

**Exit gate**

- [ ] Users can upload, browse, and select assets through stable gallery flows.
- [ ] Token templates are manageable outside ad hoc editor forms.
- [ ] Library items display enough metadata to be reusable across maps.
- [ ] Upload validation rejects malformed or unsupported files before they enter the library.

### Week 12 (2026-06-01 to 2026-06-07) — Rich token schema and gameplay-facing token metadata

**Milestone:** Milestone 4  
**Primary outcome:** Upgrade tokens from simple visuals into structured gameplay objects.

**Checklist**

- [ ] Extend token models with token type, constraints, descriptions, actions, trigger conditions, and visibility defaults.
- [ ] Add player-marker support and UI for token role/behavior settings.
- [ ] Update gallery cards and editor forms to expose the new token fields.
- [ ] Write validation rules so invalid trigger/action payloads are rejected consistently.

**Technical requirements**

- [ ] Define token behavior payloads as typed discriminated unions instead of loose JSON blobs.
- [ ] Keep visibility defaults separate from session-specific visibility state so play mode can override safely.

**Exit gate**

- [ ] Token records carry the metadata required by play mode and later multiplayer work.
- [ ] Editor and gallery surfaces can create and edit the extended token schema.
- [ ] Validation prevents malformed token behavior payloads from being saved.
- [ ] Token defaults can be reused by session logic without mutating template records.

### Week 13 (2026-06-08 to 2026-06-14) — Text-first notes, media slots, and map material accounting

**Milestone:** Milestone 4  
**Primary outcome:** Round out content structures that support discovery and physical-build workflows.

**Checklist**

- [ ] Refactor notes to a text-first content model with schema-ready media attachment slots.
- [ ] Add material accounting fields to maps for required build materials and manual overrides.
- [ ] Support manual material overrides for imported maps.
- [ ] Update editor and detail views to display the new note and material structures cleanly.

**Technical requirements**

- [ ] Split note content from note visibility rules so later session reveal logic can evaluate visibility without parsing presentation data.
- [ ] Version map-material payloads to support imported-map normalization later.

**Exit gate**

- [ ] Notes are no longer blocked by loose free-form content assumptions.
- [ ] Maps can store build-material requirements in a structured way.
- [ ] Imported maps can override default material accounting without schema hacks.
- [ ] Note visibility and content schemas are independently testable.

### Week 14 (2026-06-15 to 2026-06-21) — Public map gallery MVP

**Milestone:** Milestone 5  
**Primary outcome:** Open the discovery loop with a public-facing map browsing experience.

**Checklist**

- [ ] Build the map gallery with search, filtering, preview cards, and ownership/access badges.
- [ ] Add map actions for edit, delete, share, and copy-to-my-collection where permitted.
- [ ] Allow anonymous browsing for public maps while preserving sign-in requirements for saving or copying.
- [ ] Expose publication state clearly in both map detail and gallery list views.

**Technical requirements**

- [ ] Enforce publication checks in backend queries instead of relying on frontend filtering.
- [ ] Add indexing and cache behavior for public-gallery queries before opening the surface broadly.

**Exit gate**

- [ ] Public maps are browseable without authentication and private maps remain protected.
- [ ] Signed-in users can act on owned/shared maps through clear gallery actions.
- [ ] Gallery cards show enough state to understand access and authorship quickly.
- [ ] Anonymous requests never receive private map payloads through list or detail endpoints.

### Week 15 (2026-06-22 to 2026-06-28) — Token gallery browsing and reusable library workflows

**Milestone:** Milestone 5  
**Primary outcome:** Give tokens the same discoverability and management quality as maps.

**Checklist**

- [ ] Build the token gallery with browse, filter, preview, edit, duplicate, and delete flows.
- [ ] Connect token gallery actions back into editor selection and map creation workflows.
- [ ] Ensure token ownership, publication, and shared-library rules mirror the intended access model.
- [ ] Add smoke tests for anonymous, shared, and owner token views.

**Technical requirements**

- [ ] Normalize token search/filter inputs so map and token galleries behave consistently.
- [ ] Define duplication rules for template ownership, media references, and publication state.

**Exit gate**

- [ ] Tokens can be browsed and managed through a dedicated gallery flow.
- [ ] Editor token selection uses the same source of truth as the gallery.
- [ ] Access rules work consistently across token list, detail, and edit actions.
- [ ] Duplicated token templates retain valid asset references and editable ownership.

### Week 16 (2026-06-29 to 2026-07-05) — Search indexing, publication rules, and discovery hardening

**Milestone:** Milestone 5  
**Primary outcome:** Finish discovery with production-ready query behavior and access safety.

**Checklist**

- [ ] Index search on map names, tags/themes, owner, collection, and publication state.
- [ ] Tune map and token filtering behavior so common browse tasks stay fast and predictable.
- [ ] Harden publication transitions and public/private edge cases with dedicated regression tests.
- [ ] Verify copy/save actions still require sign-in even when anonymous browsing is enabled.

**Technical requirements**

- [ ] Define explicit publication-state transition rules and rejection cases.
- [ ] Add query-performance budgets for common search/filter combinations.

**Exit gate**

- [ ] Discovery queries return stable, relevant results for the indexed fields.
- [ ] Publication state changes do not leak private content.
- [ ] Anonymous users can browse but cannot save, copy, or mutate content.
- [ ] Search performance stays inside the agreed query budget for representative datasets.

### Week 17 (2026-07-06 to 2026-07-12) — Physical catalog, aliases, and inventory foundations

**Milestone:** Milestone 6  
**Primary outcome:** Lay the data foundation for physical-build interoperability.

**Checklist**

- [ ] Add `physical_piece`, `physical_piece_alias`, `inventory_item`, and `map_build_requirement` schemas.
- [ ] Model kits, materials, dimensions, theme tags, and substitution metadata for physical pieces.
- [ ] Create catalog-management and inventory-entry flows for owned/desired physical pieces.
- [ ] Seed a representative starter catalog broad enough to validate matching logic.

**Technical requirements**

- [ ] Keep physical-piece identity stable across aliases so matching logic is deterministic.
- [ ] Add import/seed validation that prevents duplicate aliases and invalid substitution graphs.

**Exit gate**

- [ ] Physical pieces and user inventory can be stored in a structured, queryable way.
- [ ] Aliases and theme tags exist for cross-matching similar pieces.
- [ ] Starter catalog coverage is sufficient to exercise real matching scenarios.
- [ ] Catalog seeds load repeatably without identity drift.

### Week 18 (2026-07-13 to 2026-07-19) — Catalog-first IRL-to-online compatibility search

**Milestone:** Milestone 6  
**Primary outcome:** Let users search for digital maps based on the pieces they own or want.

**Checklist**

- [ ] Build the intake flow where users select owned or desired physical pieces from the catalog.
- [ ] Implement compatibility scoring for `buildable as-is`, `buildable with substitutions`, and `missing pieces`.
- [ ] Add reverse search from inventory to compatible maps or map sections.
- [ ] Make matching deterministic so the same inventory and map inputs always produce the same score.

**Technical requirements**

- [ ] Define the compatibility algorithm inputs and weights in code and docs instead of hiding them in UI behavior.
- [ ] Cache or precompute high-cost matching paths where the catalog size demands it.

**Exit gate**

- [ ] Users can run compatibility searches from physical inventory to online content.
- [ ] Scoring buckets are understandable and repeatable.
- [ ] Results clearly explain why a map is or is not buildable.
- [ ] Deterministic tests prove the same inputs produce the same compatibility result.

### Week 19 (2026-07-20 to 2026-07-26) — Digital-to-physical build-sheet export

**Milestone:** Milestone 6  
**Primary outcome:** Support exporting a digital map into a practical physical build summary.

**Checklist**

- [ ] Implement build-sheet export with required piece lists, counts, substitutes, grouped sections, and per-level breakdowns.
- [ ] Support manual override of imported or imperfect build requirements before export.
- [ ] Add a print-friendly or download-friendly render of the build-sheet output.
- [ ] Test exported counts against representative multi-level maps and linked collections.

**Technical requirements**

- [ ] Use the same build-requirement source data for screen render and export so counts cannot diverge.
- [ ] Include export metadata such as schema version, source map revision, and generated-at timestamp.

**Exit gate**

- [ ] A digital map can produce a build sheet that is understandable without opening the editor.
- [ ] Substitute logic is visible and deterministic.
- [ ] Per-level and grouped-section breakdowns match the underlying map data.
- [ ] Export artifacts are traceable back to the source map revision.

### Week 20 (2026-07-27 to 2026-08-02) — Reversible physical mapping and interoperability polish

**Milestone:** Milestone 6  
**Primary outcome:** Close the loop so digital content can be intentionally designed for physical reconstruction.

**Checklist**

- [ ] Add reversible mapping between tile/token metadata and physical block definitions.
- [ ] Validate that reverse search, build-sheet export, and editor metadata all read the same physical mapping rules.
- [ ] Write deterministic tests for substitution, compatibility scoring, and reverse lookup behavior.
- [ ] Keep photo recognition and external vendor/import integrations explicitly out of scope.

**Technical requirements**

- [ ] Define a canonical mapping layer so editor, export, and compatibility services cannot fork their own interpretation.
- [ ] Add fixture-based regression tests for representative reversible and non-reversible cases.

**Exit gate**

- [ ] Digital-to-physical mapping is reversible for supported content types.
- [ ] Compatibility and export features consume the same source-of-truth mapping layer.
- [ ] Interoperability v1 is complete without slipping into photo-recognition scope.
- [ ] Unsupported mapping cases fail explicitly instead of silently degrading.

### Week 21 (2026-08-03 to 2026-08-09) — Play mode v1 foundations and browser-session lifecycle

**Milestone:** Milestone 7  
**Primary outcome:** Stand up the host-authoritative session layer for local/shared-screen play with reconnectable browser sessions.

**Checklist**

- [ ] Add `game_session`, `game_participant`, `game_browser_session`, `game_participant_view`, and `game_fog_chunk` models plus lifecycle APIs.
- [ ] Implement launch-from-map and launch-from-collection flows.
- [ ] When a browser joins a game, issue a unique `HttpOnly` cookie that identifies an opaque browser-session record rather than storing the raw `game_session_id`.
- [ ] Persist enough participant, view, and snapshot state to reopen an in-progress local session safely after refresh or restart.

**Technical requirements**

- [ ] Permission checks must evaluate `map membership`, `participant.role`, `auth_session_id` when present, browser-session validity, and session status on the server.
- [ ] Define cookie rotation, expiry, revoke, and guest-player reclaim behavior before the join flow is accepted.

**Exit gate**

- [ ] A local session can be created from either a map or a collection.
- [ ] Refresh reconnects the same browser to the same participant record without creating duplicates.
- [ ] Invalid, expired, or revoked browser-session cookies cannot resume the session.
- [ ] No trusted permission path depends on a raw client-provided `game_session_id`.

### Week 22 (2026-08-10 to 2026-08-16) — GM and player views with per-participant visibility

**Milestone:** Milestone 7  
**Primary outcome:** Differentiate how the same board is rendered for GM and each player, including GM preview of any player view.

**Checklist**

- [ ] Implement GM full view, player filtered view, and a GM `view as player` switch for each participant.
- [ ] Add hidden-object handling, note reveal rules, and per-participant fog control behavior.
- [ ] Persist participant view state so reconnect restores the right map, camera, and visible fog state.
- [ ] Test GM/player separation against notes, tokens, fog, linked levels, and guest-player sessions.

**Technical requirements**

- [ ] The GM preview must use the same visibility pipeline as the real player response path, not a separate UI-only approximation.
- [ ] Fog changes must be versioned by `session + participant + map + chunk` and emitted through the session event stream.

**Exit gate**

- [ ] GM and player views render different information from the same session state.
- [ ] GM can switch into any player view and see exactly what that player would see.
- [ ] Fog reveal/hide changes persist and survive reconnect.
- [ ] Hidden notes, hidden tokens, and GM-only data never leak through player payloads.

### Week 23 (2026-08-17 to 2026-08-23) — Turn tools, token movement visualization, and v1 play polish

**Milestone:** Milestone 7  
**Primary outcome:** Finish the first playable shared-screen experience on top of the reconnectable session foundation.

**Checklist**

- [ ] Add step counters, turn counters, and token movement visualization.
- [ ] Polish local session controls, reveal flows, join/resume behavior, and session close behavior.
- [ ] Add timeout and cleanup rules for abandoned sessions and stale browser sessions.
- [ ] Run end-to-end tests from map launch, collection launch, play, save, refresh, reconnect, and reopen flows.

**Technical requirements**

- [ ] Introduce deterministic event ordering and idempotent action handling for move/reveal/turn events.
- [ ] Compact or snapshot session state so long-running local sessions do not depend on replaying an unbounded event stream.

**Exit gate**

- [ ] Shared local play supports the core loop needed for table use.
- [ ] Session state survives normal stop/start usage and browser refresh.
- [ ] Launch paths from map and collection both work reliably.
- [ ] Cleanup rules revoke stale browser sessions without breaking active ones.

### Week 24 (2026-08-24 to 2026-08-30) — Profile route and user preference management

**Milestone:** Milestone 8  
**Primary outcome:** Give users a durable place to own identity and default behaviors.

**Checklist**

- [ ] Build the profile route with name, username/display name, avatar, and language editing.
- [ ] Add `userPreferences` editing for default editor settings and gameplay/display preferences.
- [ ] Offer preference setup during registration and allow later editing from profile.
- [ ] Add validation and migration handling for existing users with missing preference records.

**Technical requirements**

- [ ] Keep user preferences versioned so new flags can be added without breaking older records.
- [ ] Ensure gameplay-display preferences do not bypass session-level ABAC checks.

**Exit gate**

- [ ] Users can edit their profile and preferences without manual admin intervention.
- [ ] Registration can capture initial preference choices cleanly.
- [ ] Legacy users are backfilled into the new preference model safely.
- [ ] Preferences influence defaults only where policies allow them.

### Week 25 (2026-08-31 to 2026-09-06) — Onboarding, contextual help, i18n completion, and responsive coverage

**Milestone:** Milestone 8  
**Primary outcome:** Make the new feature set learnable and usable beyond power users on desktop.

**Checklist**

- [ ] Add contextual help and shortcut references for editor, gallery, physical-build flows, and play mode.
- [ ] Create new-user onboarding guidance for the highest-friction surfaces.
- [ ] Complete multilingual support for all newly added routes and flows.
- [ ] Harden responsive layouts for browsing, build sheets, profile, and play views on tablet/mobile.

**Technical requirements**

- [ ] Keep help content keyed to stable route or feature IDs so docs survive UI copy changes.
- [ ] Add responsive regression coverage for play-mode launch, join, and reconnect flows.

**Exit gate**

- [ ] Every new major surface has at least one embedded help/onboarding path.
- [ ] All new UI strings are translated through the supported i18n pipeline.
- [ ] Non-editor surfaces are usable on smaller screens without functional breakage.
- [ ] Join/resume flows remain usable on tablet and phone layouts where supported.

### Week 26 (2026-09-07 to 2026-09-13) — Generator service contract and editor generation panel

**Milestone:** Milestone 9  
**Primary outcome:** Introduce generation only after manual editing and saved content structures are stable.

**Checklist**

- [ ] Add a dedicated generator service with a clearly versioned contract.
- [ ] Build the editor-side generation panel with seeded, parameter-driven preset generation.
- [ ] Support filling a selected area while preserving surrounding manual edits.
- [ ] Feature-flag generator access until deterministic output is verified.

**Technical requirements**

- [ ] Define generator input and output schemas separately from editor UI state.
- [ ] Require generation requests to include seed, algorithm version, and affected bounds for auditability.

**Exit gate**

- [ ] The editor can request seeded generation for a selected area.
- [ ] Generator output is scoped and does not overwrite unrelated content accidentally.
- [ ] Service boundaries are clean enough to evolve generator presets later.
- [ ] Generated content can be traced back to a specific seed and contract version.

### Week 27 (2026-09-14 to 2026-09-20) — Generator integration, editability, and event-log reuse

**Milestone:** Milestone 9  
**Primary outcome:** Make generated output behave exactly like hand-authored content after creation.

**Checklist**

- [ ] Convert generated output into normal editable tiles/tokens immediately after generation.
- [ ] Reuse the same save, versioning, and event-log flows used by manual edits.
- [ ] Add deterministic-by-seed tests and regression tests for post-generation editing.
- [ ] Verify generator output does not break chunk versioning, physical mapping, or play-mode rendering.

**Technical requirements**

- [ ] Do not introduce a generator-only persistence format after the generation step completes.
- [ ] Emit generation events into the same audit/history system used for manual edits and session changes.

**Exit gate**

- [ ] Generated areas are editable immediately with no special-case editor path.
- [ ] The same seed and parameters reproduce the same layout.
- [ ] Generation does not compromise any existing persistence or interoperability contract.
- [ ] Generation history is inspectable through the normal event-log tooling.

### Week 28 (2026-09-21 to 2026-09-27) — Performance optimization and 2-second load target work

**Milestone:** Milestone 10  
**Primary outcome:** Bring the main product paths into acceptable performance before release.

**Checklist**

- [ ] Profile and optimize chunk loading, editor rendering, gallery search, catalog matching, and play-mode launch.
- [ ] Add instrumentation and budgets for normal-map load times and large-map stress cases.
- [ ] Tune caching, pagination, and render invalidation so common actions stay fast.
- [ ] Run representative performance tests for large maps, gallery queries, catalog matching, and play-mode resume.

**Technical requirements**

- [ ] Define per-surface budgets for initial load, join/resume, and major mutation actions.
- [ ] Capture server and client metrics with comparable identifiers so regressions can be traced end to end.

**Exit gate**

- [ ] Normal maps meet the 2-second load target on representative environments.
- [ ] The biggest regressions are identified with instrumentation instead of anecdotal reports.
- [ ] Performance tests exist for the highest-risk paths.
- [ ] Play-mode join and reconnect paths have explicit performance baselines.

### Week 29 (2026-09-28 to 2026-10-04) — Security, storage, GDPR, and audit readiness

**Milestone:** Milestone 10  
**Primary outcome:** Complete the operational controls needed for a real release.

**Checklist**

- [ ] Add media backup/storage strategy and retention assumptions.
- [ ] Implement GDPR-related user data handling for profile, content, auth, and play-session data where required.
- [ ] Lock HTTPS-only deployment assumptions into config and documentation.
- [ ] Add audit-friendly access logs and event logs for sensitive actions, session joins, reconnects, and shared-content access.

**Technical requirements**

- [ ] Hash reconnect and invite secrets at rest and define revoke/rotation procedures.
- [ ] Document data-retention and deletion behavior for `game_session`, `game_browser_session`, and session event records.

**Exit gate**

- [ ] Operational data-handling requirements are documented and implemented for the current feature set.
- [ ] Sensitive actions are auditable.
- [ ] Deployment assumptions match the security posture expected for release.
- [ ] Session cookies, reconnect tokens, and session event data meet the agreed security standard.

### Week 30 (2026-10-05 to 2026-10-11) — CI hardening, migration safety, demo data, and release candidate

**Milestone:** Milestone 10  
**Primary outcome:** Ship the first full release candidate for the editor-first platform.

**Checklist**

- [ ] Finalize CI checks, migration safety gates, and rollback instructions.
- [ ] Add seed/demo data that exercises editor, gallery, physical-build, and play-mode flows.
- [ ] Write deployment docs and release runbooks.
- [ ] Run full regression across auth, editor, discovery, interoperability, play mode, profile, generator, and responsive surfaces.

**Technical requirements**

- [ ] CI must validate migrations, seed data, policy checks, and reconnect/session regression suites before green status.
- [ ] Release runbooks must include session-cookie rotation, revoke, and stale-session cleanup procedures.

**Exit gate**

- [ ] A release candidate exists for Milestones 1 through 10.
- [ ] CI blocks unsafe migrations and broken core flows.
- [ ] Team members can deploy and validate the product from written docs alone.
- [ ] Demo data covers at least one owner, GM, player, viewer, and guest-player scenario.

### Week 31 (2026-10-12 to 2026-10-18) — Gameplay v2 architecture, invite flows, and participant model extensions

**Milestone:** Milestone 11  
**Primary outcome:** Open the door to real online multiplayer without undoing the local-play foundation.

**Checklist**

- [ ] Extend `game_session`, `game_participant`, and `game_browser_session` with connection state, presence timestamps, invite metadata, resumable snapshots, and multi-browser participation support.
- [ ] Implement invite-link and authenticated join flows.
- [ ] Define session ownership, host transfer, guest upgrade, and join/auth rules explicitly.
- [ ] Add compatibility checks so earlier maps, collections, tokens, notes, and physical metadata work unchanged in online sessions.

**Technical requirements**

- [ ] Store invite and reconnect secrets hashed and make both independently revocable and rotatable.
- [ ] Define how authenticated rejoin, guest rejoin, and browser replacement map onto participant identity without duplicate participants.

**Exit gate**

- [ ] The data model supports online participation and reconnect scenarios.
- [ ] Invite-link and authenticated join flows work behind an online-session flag.
- [ ] Older content remains loadable in the v2 session model.
- [ ] Participant identity rules prevent duplicate or orphaned participant records during rejoin.

### Week 32 (2026-10-19 to 2026-10-25) — Real-time synchronization, presence, and reconnect handling

**Milestone:** Milestone 11  
**Primary outcome:** Make the online session feel live and resilient instead of fragile.

**Checklist**

- [ ] Implement real-time synchronization for token movement, fog changes, visibility reveals, note reveals, and turn/step state.
- [ ] Add participant presence indicators, disconnect detection, and reconnect handling.
- [ ] Define conflict rules for simultaneous updates and host-authoritative actions.
- [ ] Load-test realistic multi-user session traffic early instead of waiting for final QA.

**Technical requirements**

- [ ] Use authoritative event ordering and idempotent mutation semantics across HTTP and realtime transports.
- [ ] Support reconnect from a valid browser-session cookie without replaying the entire session from scratch.

**Exit gate**

- [ ] Core gameplay state syncs live between connected participants.
- [ ] Reconnect restores the participant to a correct current state.
- [ ] Presence and conflict behavior are predictable under moderate load.
- [ ] Realtime and HTTP paths enforce the same permission and visibility rules.

### Week 33 (2026-10-26 to 2026-11-01) — Permissions, spectator roles, persistence/resume, and GM tooling

**Milestone:** Milestone 11  
**Primary outcome:** Finish the advanced collaborative feature set that differentiates v2 from local mode.

**Checklist**

- [ ] Add player-specific permissions, per-participant visibility overrides, and observer/spectator roles.
- [ ] Implement session persistence and resume so prior board state and reveals can be reopened accurately.
- [ ] Add stronger GM tooling: initiative/turn ordering, temporary overlays, pings, and switch-to-player-view controls.
- [ ] Test visibility isolation so one player's revealed data never leaks to another accidentally.

**Technical requirements**

- [ ] Reuse a single visibility evaluator across HTTP responses, realtime pushes, reconnect snapshots, and GM preview mode.
- [ ] Persist participant-specific fog and reveal state in a form that can be resumed without replay ambiguity.

**Exit gate**

- [ ] Permissions and role variants behave correctly for all participant types.
- [ ] Saved sessions reopen with the expected state and visibility history.
- [ ] GM-only tools work without exposing hidden controls to players.
- [ ] GM preview of any participant matches the actual participant-visible state.

### Week 34 (2026-11-02 to 2026-11-08) — Linked-level handoff, action history, rollback, and gameplay v2 release pass

**Milestone:** Milestone 11  
**Primary outcome:** Close multiplayer with the advanced safety and continuity tools needed for real use.

**Checklist**

- [ ] Support map handoff between linked levels during online sessions.
- [ ] Add action/event history for rollback, audit, and troubleshooting.
- [ ] Run concurrency, reconnect, resume, visibility-isolation, and rollback regression suites against representative sessions.
- [ ] Write gameplay v2 release docs and the post-launch monitoring checklist.

**Technical requirements**

- [ ] Preserve participant visibility state and browser-session validity across linked-level transitions.
- [ ] Define rollback boundaries so session history can be repaired without corrupting auth, participant identity, or fog state.

**Exit gate**

- [ ] Online sessions can traverse linked levels without losing state.
- [ ] History and rollback tooling exist for GM recovery and audit needs.
- [ ] Gameplay v2 is ready for rollout with documented operational monitoring.
- [ ] Linked-level handoff preserves participant-specific view and fog state correctly.

## Release checkpoints

- **End of Week 3 (2026-04-05): Foundation checkpoint.** Routes, typed models, ABAC, and session concepts are stable enough for feature development.
- **End of Week 7 (2026-05-03): Internal editor MVP checkpoint.** The manual editor is usable for internal map creation.
- **End of Week 16 (2026-07-05): Discovery checkpoint.** Maps and tokens are browseable with publication and access rules in place.
- **End of Week 20 (2026-08-02): Interoperability checkpoint.** Physical catalog, compatibility, and build-sheet export work end-to-end.
- **End of Week 23 (2026-08-23): Play Mode v1 checkpoint.** Local/shared-screen play works with reconnectable browser sessions, GM/player separation, and persisted fog/view state.
- **End of Week 30 (2026-10-11): Release 1 candidate.** Milestones 1-10 are complete and hardened for launch.
- **End of Week 34 (2026-11-08): Release 2 candidate.** Gameplay v2 online multiplayer is complete and ready for rollout.

## Scope guardrails

- Do not store raw `game_session_id` in a cookie as the primary reconnect mechanism; use opaque browser-session identity instead.
- Do not pull photo recognition, vendor imports, or external catalog ingestion into Milestone 6 v1.
- Do not expand generator scope beyond seeded, parameter-driven preset generation in the first pass.
- Do not start spectator/observer, live presence, or reconnect work during Play Mode v1 beyond the browser-session reconnect foundation.
- Do not treat responsive support for the editor as equal priority with desktop authoring; browsing, build-sheet, play, and profile surfaces matter first on small screens.

## What to do if a week slips

- First cut polish, not foundations: keep schema, ABAC, and API contracts on time even if visual refinement moves by a week.
- Protect Weeks 28-30 from feature creep; use them for hardening, not late major feature starts.
- If interoperability slips, delay generator by one week before stealing time from Play Mode v1 or release hardening.
- If Play Mode v1 slips, keep the opaque browser-session reconnect and GM/player visibility work before adding more UX polish.
- If Gameplay v2 slips, ship it behind flags rather than destabilizing the Release 1 editor-first product.
