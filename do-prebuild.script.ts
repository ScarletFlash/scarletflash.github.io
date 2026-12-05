import { glob, mkdir, rm } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import sharp from 'sharp';
import { AVATAR_IMAGE_WIDTHS } from './src/declarations/constants/avatar-image-widths.ts';
import { REFERRAL_SLIDE_IMAGE_WIDTHS } from './src/declarations/constants/referral-slide-image-widths.ts';

interface ImageVariantSet {
  readonly sourcePattern: string;
  readonly widths: readonly number[];
}

interface ImageVariant {
  readonly sourcePath: string;
  readonly outputPath: string;
  readonly width: number;
  readonly quality: number;
}

const SOURCE_DIRECTORY = join('src', 'assets');
const OUTPUT_DIRECTORY = join('public', 'assets');
const OUTPUT_EXTENSION = '.webp';
const PLACEHOLDER_SUFFIX = '.placeholder';
const WIDTH_SUFFIX_SEPARATOR = '-';
const WIDTH_DESCRIPTOR = 'w';
const PLACEHOLDER_WIDTH = 32;
const VARIANT_QUALITY = 80;
const PLACEHOLDER_QUALITY = 50;
const COMPRESSION_EFFORT = 6;
const IMAGE_VARIANT_SETS: readonly ImageVariantSet[] = [
  { sourcePattern: 'avatar.webp', widths: AVATAR_IMAGE_WIDTHS },
  { sourcePattern: 'raycast/*.png', widths: REFERRAL_SLIDE_IMAGE_WIDTHS }
];

const imageVariants: readonly ImageVariant[] = (
  await Promise.all(
    IMAGE_VARIANT_SETS.map(async ({ sourcePattern, widths }: ImageVariantSet) =>
      (await Array.fromAsync(glob(sourcePattern, { cwd: SOURCE_DIRECTORY }))).flatMap(
        (sourceFile: string): readonly ImageVariant[] => {
          const sourcePath = join(SOURCE_DIRECTORY, sourceFile);
          const outputBasePath = join(OUTPUT_DIRECTORY, dirname(sourceFile), basename(sourceFile, extname(sourceFile)));

          return widths
            .map((width: number): ImageVariant => ({
              sourcePath,
              outputPath: `${outputBasePath}${WIDTH_SUFFIX_SEPARATOR}${width}${WIDTH_DESCRIPTOR}${OUTPUT_EXTENSION}`,
              width,
              quality: VARIANT_QUALITY
            }))
            .concat({
              sourcePath,
              outputPath: `${outputBasePath}${PLACEHOLDER_SUFFIX}${OUTPUT_EXTENSION}`,
              width: PLACEHOLDER_WIDTH,
              quality: PLACEHOLDER_QUALITY
            });
        }
      )
    )
  )
).flat();

await rm(OUTPUT_DIRECTORY, { recursive: true, force: true });
await Promise.all(
  Array.from(
    new Set(imageVariants.map(({ outputPath }: ImageVariant) => dirname(outputPath))),
    (outputDirectory: string) => mkdir(outputDirectory, { recursive: true })
  )
);
await Promise.all(
  imageVariants.map(({ sourcePath, outputPath, width, quality }: ImageVariant) =>
    sharp(sourcePath)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, effort: COMPRESSION_EFFORT })
      .toFile(outputPath)
  )
);
