import { mkdir, writeFile } from "fs/promises";
import { randomBytes } from "crypto";
import path from "path";

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

export class UploadError extends Error {}

/**
 * Save an uploaded photo under public/uploads/<folder>/ and return its public URL.
 * The extension comes from the MIME type, never from the uploaded file name.
 */
export async function saveImage(file: File, folder: "proofs" | "attempts", baseName: string): Promise<string> {
  if (!file.type.startsWith("image/")) throw new UploadError("File must be an image");
  if (file.size > 10 * 1024 * 1024) throw new UploadError("Photo too large (max 10MB)");

  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  const safeBase = baseName.replace(/[^A-Za-z0-9-]/g, "");
  // A random part makes the address impossible to guess (photos are only reachable by their link)
  const filename = `${safeBase}-${Date.now()}-${randomBytes(8).toString("hex")}.${IMAGE_EXT[file.type] || "jpg"}`;
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${folder}/${filename}`;
}
