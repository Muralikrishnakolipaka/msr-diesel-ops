import sharp from "sharp";
import { Refused } from "@/features/identity/domain/access";

const MAX_BYTES = 1024 * 1024;

/** Reads the picture itself (not its name or claimed type) and writes a fresh, small PNG. */
export async function toLogoPng(file: Buffer): Promise<Uint8Array<ArrayBuffer>> {
  const refusal = new Refused("Use a PNG, JPEG or WebP picture of at most 1 MB.");
  if (file.length > MAX_BYTES) throw refusal;
  try {
    const picture = sharp(file, { limitInputPixels: 16_000_000 });
    const { format } = await picture.metadata();
    if (!["png", "jpeg", "webp"].includes(format ?? "")) throw refusal;
    return new Uint8Array(await picture.resize(256, 256, { fit: "inside", withoutEnlargement: true }).png().toBuffer());
  } catch {
    throw refusal;
  }
}
