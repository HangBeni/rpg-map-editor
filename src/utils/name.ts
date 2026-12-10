export const appName = 'Realm Forge';

export function getNameInitial(name?: string | null) {
  return name?.trim().charAt(0).toUpperCase() ?? '?';
}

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
