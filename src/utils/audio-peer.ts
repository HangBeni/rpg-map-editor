let peerId: string | undefined;

/** One identity per browser tab, shared by map subscriptions and audio controls. */
export function getAudioPeerId() {
  if (typeof window === 'undefined') return undefined;
  return (peerId ??= crypto.randomUUID());
}
