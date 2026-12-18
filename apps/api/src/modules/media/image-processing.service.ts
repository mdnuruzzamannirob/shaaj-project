import sharp from "sharp";

export const maxImageBytes = 5 * 1024 * 1024;
export const maxSourceLength = 4 * Math.ceil(maxImageBytes / 3) + 24;
const maxPixels = 24_000_000;
const maxDimension = 8_000;

const signatures = {
  jpeg: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  png: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  webp: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
} as const;
type ImageFormat = keyof typeof signatures;

export class InvalidImageError extends Error {}

function decodeSource(source: string): { data: Buffer; format: ImageFormat } {
  const header = /^data:image\/(jpeg|png|webp);base64,/.exec(source);
  if (!header || source.length > maxSourceLength) throw new InvalidImageError();
  const format = header[1] as ImageFormat;
  const encoded = source.slice(header[0].length);
  const data = Buffer.from(encoded, "base64");
  if (data.length === 0 || data.length > maxImageBytes || data.toString("base64") !== encoded || !signatures[format](data)) {
    throw new InvalidImageError();
  }
  return { data, format };
}

export async function renderImage(source: string) {
  const { data, format } = decodeSource(source);
  const image = sharp(data, { failOn: "warning", limitInputPixels: maxPixels });
  try {
    const metadata = await image.metadata();
    if (
      metadata.format !== format || metadata.width > maxDimension || metadata.height > maxDimension
      || (metadata.pages ?? 1) !== 1
    ) {
      throw new InvalidImageError();
    }

    const renditions = [{ name: "display", size: 1600 }, { name: "thumbnail", size: 320 }] as const;
    return await Promise.all(renditions.map(async ({ name, size }) => {
      const rendered = await image.clone().autoOrient()
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      return { name, data: rendered.data, width: rendered.info.width, height: rendered.info.height };
    }));
  } catch {
    throw new InvalidImageError();
  }
}
