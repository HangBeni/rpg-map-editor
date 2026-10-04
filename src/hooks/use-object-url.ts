import { useEffect, useState } from 'react';

export function useObjectUrl(blob: Blob | undefined) {
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(
    null
  );

  useEffect(() => {
    const url = blob ? URL.createObjectURL(blob) : undefined;
    // oxlint-disable-next-line react/set-state-in-effect -- Publish the effect-owned URL; creating it during render can leak on abandoned renders.
    setPreview(blob && url ? { blob, url } : null);
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return preview && preview.blob === blob ? preview.url : undefined;
}
