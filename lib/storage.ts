/**
 * Storage adapter — Cloudflare R2 when configured, otherwise local filesystem.
 * Local disk code lives in `storage-local.ts` and is only required outside Vercel,
 * so Turbopack does not pull `path.join(process.cwd(), …)` into the server bundle.
 */

import { randomUUID } from "crypto";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { StorageAdapter, StoredFile } from "@/lib/storage-types";
import { optimizeProductImage } from "@/lib/image-optimize";
import { CARD_IMAGE_SUFFIX } from "@/lib/image-url";

export type { StorageAdapter, StoredFile } from "@/lib/storage-types";

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const ALLOWED_VIDEO_MIME: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};

function sniffImageExt(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return ".jpg";
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return ".png";
  }
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return ".gif";
  }
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}

function sniffVideoExt(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12);
    if (brand.startsWith("qt")) return ".mov";
    return ".mp4";
  }
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return ".webm";
  }
  return null;
}

function normalizeMime(contentType: string): string {
  return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
}

/** Validate image or video bytes; returns extension + canonical mime. */
export function prepareMediaUpload(
  file: Buffer,
  contentType: string
): { ext: string; mime: string } {
  const mime = normalizeMime(contentType);

  if (ALLOWED_IMAGE_MIME[mime]) {
    const sniffed = sniffImageExt(file);
    if (!sniffed) {
      throw new Error("File content is not a valid image.");
    }
    return { ext: sniffed, mime };
  }

  if (ALLOWED_VIDEO_MIME[mime]) {
    const sniffed = sniffVideoExt(file);
    if (!sniffed) {
      throw new Error("File content is not a valid video.");
    }
    if (sniffed === ".webm") {
      return { ext: ".webm", mime: "video/webm" };
    }
    if (sniffed === ".mov") {
      return { ext: ".mov", mime: "video/quicktime" };
    }
    return { ext: ".mp4", mime: "video/mp4" };
  }

  throw new Error(
    "Only JPEG, PNG, WebP, GIF images and MP4/WebM videos are allowed."
  );
}

function objectKey(ext: string, kind: "image" | "video"): string {
  const folder = kind === "video" ? "videos" : "uploads";
  return `${folder}/${randomUUID()}${ext}`;
}

function mediaKind(mime: string): "image" | "video" {
  return mime.startsWith("video/") ? "video" : "image";
}

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
  jurisdiction: string;
};

function r2Endpoint(accountId: string, jurisdiction: string): string {
  const juris = jurisdiction.trim().toLowerCase();
  if (juris && juris !== "default") {
    return `https://${accountId}.${juris}.r2.cloudflarestorage.com`;
  }
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

function readR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/$/, "");
  const jurisdiction = process.env.R2_JURISDICTION?.trim() ?? "";

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl,
    jurisdiction,
  };
}

class R2StorageAdapter implements StorageAdapter {
  private client: S3Client;
  private bucket: string;
  private publicUrl: string;

  constructor(config: R2Config) {
    this.bucket = config.bucket;
    this.publicUrl = config.publicUrl;
    this.client = new S3Client({
      region: "auto",
      endpoint: r2Endpoint(config.accountId, config.jurisdiction),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async upload(
    file: Buffer,
    _filename: string,
    contentType: string
  ): Promise<StoredFile> {
    const { ext, mime } = prepareMediaUpload(file, contentType);
    const key = objectKey(ext, mediaKind(mime));

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file,
        ContentType: mime,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    return {
      url: `${this.publicUrl}/${key}`,
      key,
      contentType: mime,
    };
  }

  async put(key: string, file: Buffer, contentType: string): Promise<StoredFile> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    return { url: `${this.publicUrl}/${key}`, key, contentType };
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }
}

let cached: StorageAdapter | null = null;

function createStorage(): StorageAdapter {
  const r2 = readR2Config();
  if (r2) return new R2StorageAdapter(r2);

  // Do not import storage-local from this module — Turbopack would still scan
  // path.join(process.cwd(), …) and fail the Vercel build. Local disk uploads
  // are available via `createLocalStorageAdapter` in lib/storage-local.ts for scripts.
  throw new Error(
    "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL, and R2_JURISDICTION=eu."
  );
}

function getStorage(): StorageAdapter {
  if (!cached) cached = createStorage();
  return cached;
}

/** Lazy proxy so importing this module during `next build` does not touch disk. */
export const storage: StorageAdapter = {
  upload(file, filename, contentType) {
    return getStorage().upload(file, filename, contentType);
  },
  async delete(key) {
    await getStorage().delete?.(key);
  },
  put(key, file, contentType) {
    const adapter = getStorage();
    if (!adapter.put) throw new Error("This storage cannot write exact keys.");
    return adapter.put(key, file, contentType);
  },
};

/**
 * Store a product photo as `uploads/<uuid>.webp` (≤1600px) plus
 * `uploads/<uuid>-card.webp` (640px) for product cards — see lib/image-url.
 * Animated GIFs, or anything that can't be re-encoded, are stored as uploaded.
 */
export async function uploadProductImageFile(
  file: Buffer,
  filename: string,
  contentType: string
): Promise<StoredFile> {
  const { mime } = prepareMediaUpload(file, contentType);
  if (!mime.startsWith("image/")) throw new Error("File content is not a valid image.");

  const optimized = await optimizeProductImage(file).catch((error) => {
    console.error("[storage] image optimization failed, storing original", error);
    return null;
  });
  if (!optimized || !storage.put) return storage.upload(file, filename, contentType);

  const base = `uploads/${randomUUID()}`;
  // Card first: once the main URL is saved anywhere, its card copy exists.
  await storage.put(`${base}${CARD_IMAGE_SUFFIX}.webp`, optimized.card, "image/webp");
  return storage.put(`${base}.webp`, optimized.main, "image/webp");
}

/** True when uploads go to Cloudflare R2 instead of local disk. */
export function isR2Enabled(): boolean {
  return readR2Config() !== null;
}
