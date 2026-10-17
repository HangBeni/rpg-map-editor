import { DrizzleQueryError } from 'drizzle-orm';

/** Retries up to 2 times on PostgreSQL serialization failures (error 40001). */
export async function retrySerializationFailure<T>(
  operation: () => Promise<T>
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const cause = error instanceof DrizzleQueryError ? error.cause : error;
      if (
        attempt >= 2 ||
        !(cause instanceof Error) ||
        !('code' in cause) ||
        cause.code !== '40001'
      )
        throw error;
      // Brief jittered backoff avoids repeated collisions with session activity.
      await new Promise((resolve) =>
        setTimeout(resolve, 25 * 2 ** attempt + Math.random() * 25)
      );
    }
  }
}
