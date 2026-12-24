import { AwsClient } from 'aws4fetch';

const REQUEST_TIMEOUT_MS = 5_000;

/** A small S3-compatible client for the second copy of every drawing. */
export type DrawingBucket = {
  has(key: string): Promise<boolean>;
  get(key: string): Promise<Buffer | null>;
  put(key: string, data: Buffer): Promise<void>;
  remove(key: string): Promise<void>;
};

/** Returns null when no bucket is configured, for example in local development. */
export function createDrawingBucket(env: NodeJS.ProcessEnv = process.env): DrawingBucket | null {
  const {
    DRAWINGS_BUCKET_ENDPOINT: endpoint,
    DRAWINGS_BUCKET_NAME: name,
    DRAWINGS_BUCKET_ACCESS_KEY_ID: accessKeyId,
    DRAWINGS_BUCKET_SECRET_ACCESS_KEY: secretAccessKey,
    DRAWINGS_BUCKET_REGION: region = 'auto',
  } = env;

  if (!endpoint || !name || !accessKeyId || !secretAccessKey) return null;

  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region,
    service: 's3',
    retries: 2,
  });

  // Virtual-hosted style: the bucket name is part of the host.
  const base = new URL(endpoint);
  if (env.DRAWINGS_BUCKET_URL_STYLE === 'path') {
    base.pathname = `/${name}/`;
  } else {
    base.hostname = `${name}.${base.hostname}`;
  }

  async function send(method: string, key: string, data?: Buffer) {
    const response = await client.fetch(new URL(key, base).toString(), {
      method,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...(data && {
        body: new Uint8Array(data),
        headers: { 'Content-Type': key.endsWith('.jpg') ? 'image/jpeg' : 'image/png' },
      }),
    });

    if (!response.ok && response.status !== 404) {
      await response.body?.cancel();
      throw new Error(`Drawing bucket ${method} failed with status ${response.status}`);
    }

    return response;
  }

  return {
    async has(key) {
      return (await send('HEAD', key)).ok;
    },
    async get(key) {
      const response = await send('GET', key);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      await response.body?.cancel();
      return null;
    },
    async put(key, data) {
      const response = await send('PUT', key, data);
      await response.body?.cancel();
      // A missing object is normal when reading, but here it means a missing bucket.
      if (!response.ok) throw new Error('Drawing bucket not found');
    },
    async remove(key) {
      const response = await send('DELETE', key);
      await response.body?.cancel();
    },
  };
}
