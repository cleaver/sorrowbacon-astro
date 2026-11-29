import path from "node:path";
import sharp from "sharp";

const responsiveWidths = [480, 768, 1200];

export async function createResponsiveVariants(filename, bytes) {
  const metadata = await sharp(bytes, { failOn: "error" }).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error(`CMS image ${filename} has no usable dimensions.`);
  }

  const swapsDimensions = [5, 6, 7, 8].includes(metadata.orientation ?? 1);
  const width = swapsDimensions ? metadata.height : metadata.width;
  const height = swapsDimensions ? metadata.width : metadata.height;
  if (metadata.format === "svg" || metadata.format === "gif" || (metadata.pages ?? 1) > 1) {
    return { width, height, variants: [] };
  }

  const largestResponsiveWidth = Math.min(width, responsiveWidths[responsiveWidths.length - 1]);
  const widths = [...responsiveWidths.filter((candidate) => candidate < largestResponsiveWidth), largestResponsiveWidth];
  const basename = path.parse(filename).name;
  const variants = [];
  for (const variantWidth of widths) {
    const variantFilename = `${basename}-${variantWidth}.webp`;
    const variantBytes = await sharp(bytes)
      .rotate()
      .resize({ width: variantWidth, withoutEnlargement: true })
      .webp({ quality: 88, effort: 4 })
      .toBuffer();
    variants.push({ filename: variantFilename, bytes: variantBytes, width: variantWidth });
  }

  return { width, height, variants };
}
