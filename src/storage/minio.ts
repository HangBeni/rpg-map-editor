import { Client } from 'minio';
import { Readable } from 'node:stream';

import { serverEnv } from '@/utils/server-env';

let clientPromise: Promise<Client> | undefined;

/**
 * Lazily create the MinIO client and make sure the bucket exists.
 * The client is created on first use so the app boots even when
 * RustFS is not running yet.
 */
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
      const exists = await client.bucketExists(serverEnv.S3_BUCKET);
      if (!exists) {
        await client.makeBucket(serverEnv.S3_BUCKET);
      }
      return client;
    } catch (error) {
      // Don't cache a failed client: a transient outage must not poison
      // storage for the process lifetime.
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
 * Create a presigned GET URL for an object. The URL is ephemeral
 * (default 1 hour) and must never be persisted.
 */
export async function getPresignedUrl(key: string, expirySeconds = 3600) {
  const client = await getClient();
  return client.presignedGetObject(serverEnv.S3_BUCKET, key, expirySeconds);
}

/**
 * Bucket policy that makes objects under the `public/` prefix readable
 * without authentication. Everything else (including bucket listing) stays
 * private and is only accessible via presigned URLs.
 */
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
