import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ImageStorage } from "../interfaces/storage-provider.interface.ts";

export function loadImageStorage(env: NodeJS.ProcessEnv): ImageStorage | undefined {
  const { S3_BUCKET, S3_PUBLIC_BASE_URL, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  if (!S3_BUCKET || !S3_PUBLIC_BASE_URL) return;

  const publicBase = new URL(S3_PUBLIC_BASE_URL);
  if (!["http:", "https:"].includes(publicBase.protocol) || publicBase.username || publicBase.password || publicBase.search || publicBase.hash) {
    throw new Error("Configure a public media origin or path prefix");
  }
  if (!publicBase.pathname.endsWith("/")) publicBase.pathname += "/";

  const client = new S3Client({
    region: env.S3_REGION ?? "us-east-1",
    endpoint: S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    credentials: S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
      ? { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY }
      : undefined,
    maxAttempts: 2,
  });

  return {
    async putImage(key, bytes) {
      await client.send(new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: bytes,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      }), { abortSignal: AbortSignal.timeout(10_000) });
    },

    publicUrl(key) {
      return new URL(key, publicBase).href;
    },
  };
}
