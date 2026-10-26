export const appName = 'Realm Forge';

export function getNameInitial(name?: string | null) {
  return name?.trim().charAt(0).toUpperCase() ?? '?';
}

/**
 * Display label for a user: their username, falling back to their name when no
 * username is set. When the user opts in to `showName`, the name is appended in
 * parentheses: `username (name)`.
 */
export function getUserDisplayLabel(user: {
  username?: string | null;
  name?: string | null;
  showName?: boolean;
}): string {
  if (!user.username) return user.name ?? '';
  return user.showName && user.name
    ? `${user.username} (${user.name})`
    : user.username;
}
