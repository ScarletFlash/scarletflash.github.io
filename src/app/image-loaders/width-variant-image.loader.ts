import { type ImageLoaderConfig } from '@angular/common';
import { WIDTH_DESCRIPTOR } from '../../declarations/constants/width-descriptor';

export class WidthVariantImageLoader {
  private static readonly PATH_SEPARATOR = '/';

  private static readonly DUPLICATED_PATH_SEPARATOR = WidthVariantImageLoader.PATH_SEPARATOR.repeat(2);

  private static readonly FILE_EXTENSION_SEPARATOR = '.';

  private static readonly PLACEHOLDER_SUFFIX = `${WidthVariantImageLoader.FILE_EXTENSION_SEPARATOR}placeholder`;

  private static readonly WIDTH_SUFFIX_SEPARATOR = '-';

  public static getImageSource({ width, src, isPlaceholder: rawIsPlaceholder }: ImageLoaderConfig): string {
    const [fileEntry, ...basePathParts]: string[] = src.split(WidthVariantImageLoader.PATH_SEPARATOR).reverse();
    const basePath = basePathParts.reverse().join(WidthVariantImageLoader.PATH_SEPARATOR);
    const [fileExtension, ...fileNameParts]: string[] = fileEntry
      .split(WidthVariantImageLoader.FILE_EXTENSION_SEPARATOR)
      .reverse();
    const fileName = fileNameParts.reverse().join(WidthVariantImageLoader.FILE_EXTENSION_SEPARATOR);
    const isPlaceholder = Boolean(rawIsPlaceholder) || typeof width !== 'number';
    const variableSuffix = isPlaceholder
      ? WidthVariantImageLoader.PLACEHOLDER_SUFFIX
      : `${WidthVariantImageLoader.WIDTH_SUFFIX_SEPARATOR}${width}${WIDTH_DESCRIPTOR}`;
    const variantFileName = `${fileName}${variableSuffix}${WidthVariantImageLoader.FILE_EXTENSION_SEPARATOR}${fileExtension}`;

    return `${WidthVariantImageLoader.PATH_SEPARATOR}${basePath}${WidthVariantImageLoader.PATH_SEPARATOR}${variantFileName}`.replaceAll(
      WidthVariantImageLoader.DUPLICATED_PATH_SEPARATOR,
      WidthVariantImageLoader.PATH_SEPARATOR
    );
  }
}
