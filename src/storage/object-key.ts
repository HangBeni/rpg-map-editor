/** Extract a key from a stored S3 URI; this does not authorize bucket access. */
export function getS3Key(url: string) {
  const match = /^s3:\/\/[^/]+\/(.+)$/.exec(url);
  return match?.[1] ?? null;
}
