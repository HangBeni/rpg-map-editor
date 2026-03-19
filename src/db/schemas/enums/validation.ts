import z from 'zod';

export const mapRoleSchema = z.enum(['owner', 'gm', 'player', 'viewer']);
export const noteVisibilitySchema = z.enum(['gm_only', 'players', 'custom']);
export const tokenVisibilitySchema = z.enum(['public', 'hidden', 'gm_only']);
export const assetTypeSchema = z.enum(['image', 'audio', 'video', 'link']);
export const fogStateSchema = z.enum(['visible', 'hidden', 'explored']);

export type MapRole = z.infer<typeof mapRoleSchema>;
export type NoteVisibility = z.infer<typeof noteVisibilitySchema>;
export type TokenVisibility = z.infer<typeof tokenVisibilitySchema>;
export type AssetType = z.infer<typeof assetTypeSchema>;
export type FogState = z.infer<typeof fogStateSchema>;
