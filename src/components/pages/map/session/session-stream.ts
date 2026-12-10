export function sessionStreamHandlers(
  ready: { current: boolean },
  refresh: (channel: string | null) => void,
  disconnect: () => void
) {
  const stop = () => {
    ready.current = false;
    disconnect();
  };
  return {
    onData: (event: { channel: string | null }) => {
      if (event.channel === null) ready.current = true;
      refresh(event.channel);
    },
    onConnectionStateChange: (connection: { state: string }) => {
      if (connection.state !== 'pending') stop();
    },
    onError: stop,
    onStopped: stop,
    onComplete: stop,
  };
}
