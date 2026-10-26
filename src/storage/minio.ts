import { Client } from 'minio';
import { Readable } from 'node:stream';

import { serverEnv } from '@/utils/server-env';

let clientPromise: Promise<Client> | undefined;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/** Lazily create the MinIO client and ensure the bucket exists (created on first use so the app boots before RustFS is up). */
function getClient() {
  clientPromise ??= (async () => {
    try {
      const client = new Client({
        endPoint: serverEnv.S3_ENDPOINT,
        port: serverEnv.S3_PORT,
        useSSL: serverEnv.S3_USE_SSL,
        accessKey: serverEnv.S3_ACCESS_KEY_ID,
        secretKey: serverEnv.S3_SECRET_ACCESS_KEY,
      });
      const exists = await withTimeout(
        client.bucketExists(serverEnv.S3_BUCKET),
        5000,
        'S3 bucket check'
      );
      if (!exists) {
        await withTimeout(
          client.makeBucket(serverEnv.S3_BUCKET),
          5000,
          'S3 make bucket'
        );
      }
      return client;
    } catch (error) {
      // Don't cache a failed client: a transient outage must not poison storage for the process lifetime.
      clientPromise = undefined;
      throw error;
    }
  })();
  return clientPromise;
}

/**
 * Format an object key as the S3 URI stored in `asset.url`,
 * e.g. `s3://rpg-map-editor/assets/01J...A1B2C3.jpg`.
 */
export function formatS3Url(key: string) {
  return `s3://${serverEnv.S3_BUCKET}/${key}`;
}

/**
 * Parse the object key out of an S3 URI stored in `asset.url`.
 * Returns null when the value is not an S3 URI.
 */
export function getS3Key(url: string) {
  const match = /^s3:\/\/[^/]+\/(.+)$/.exec(url);
  return match?.[1] ?? null;
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string
) {
  const client = await getClient();
  await client.putObject(
    serverEnv.S3_BUCKET,
    key,
    Readable.from(body),
    body.length,
    { ContentType: contentType }
  );
}

export async function removeObject(key: string) {
  const client = await getClient();
  await client.removeObject(serverEnv.S3_BUCKET, key);
}

/**
 * List object keys under a prefix (e.g. `tiles/`). Returns an empty array
 * when the prefix has no objects.
 */
export async function listObjectKeys(
  prefix: string,
  recursive = true
): Promise<string[]> {
  const client = await getClient();
  const keys: string[] = [];
  await new Promise<void>((resolve, reject) => {
    const stream = client.listObjects(serverEnv.S3_BUCKET, prefix, recursive);
    stream.on('data', (item) => {
      if (item.name) keys.push(item.name);
    });
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return keys;
}

export async function getObject(key: string): Promise<Buffer> {
  const client = await getClient();
  const stream = await client.getObject(serverEnv.S3_BUCKET, key);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Presigned URLs embed the signing time, so re-signing on every call yields a
 * different string and forces browsers to refetch <img>/<audio> media on every
 * refetch (and reloads the audio element). Reuse each URL until near expiry.
 */
const presignedCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Create a presigned GET URL for an object. The URL is ephemeral
 * (default 1 hour) and must never be persisted. The same URL is returned
 * for the life of the signature.
 */
export async function getPresignedUrl(key: string, expirySeconds = 3600) {
  const cached = presignedCache.get(key);
  if (cached && cached.expiresAt - 60_000 > Date.now()) return cached.url;
  const client = await getClient();
  const url = await client.presignedGetObject(
    serverEnv.S3_BUCKET,
    key,
    expirySeconds
  );
  presignedCache.set(key, {
    url,
    // The library takes seconds (above); the cache timestamp is in ms to match Date.now().
    expiresAt: Date.now() + expirySeconds * 1000,
  });
  return url;
}

/** Bucket policy granting public read on the `public/` prefix; everything else stays private and presigned-only. */
export function buildBucketPolicy(bucketName: string) {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'PublicReadObjects',
        Effect: 'Allow',
        Principal: '*',
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${bucketName}/public/*`],
      },
    ],
  });
}

/**
 * Builds the direct (non-presigned) URL of a public attachment, served by
 * the storage endpoint itself. Only valid for paths under `public/`.
 */
export function buildPublicUrl(path: string) {
  const protocol = serverEnv.S3_USE_SSL ? 'https' : 'http';
  const port = serverEnv.S3_PORT ? `:${serverEnv.S3_PORT}` : '';
  return `${protocol}://${serverEnv.S3_ENDPOINT}${port}/${serverEnv.S3_BUCKET}/${path}`;
}
