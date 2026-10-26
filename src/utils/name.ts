export const appName = 'Realm Forge';

export function getNameInitial(name?: string | null) {
  return name?.trim().charAt(0).toUpperCase() ?? '?';
}

/**
 * Display label for a user: their display username (the entered casing),
 * falling back to the lowercase username, then to their name when neither is
 * set. When the user opts in to `showName`, the name is appended in
 * parentheses: `username (name)`.
 */
export function getUserDisplayLabel(user: {
  username?: string | null;
  displayUsername?: string | null;
  name?: string | null;
  showName?: boolean;
}): string {
  const username = user.displayUsername || user.username;
  if (!username) return user.name ?? '';
  return user.showName && user.name ? `${username} (${user.name})` : username;
}
