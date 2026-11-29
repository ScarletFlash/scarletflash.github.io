import { IMAGE_LOADER, NgOptimizedImage, type ImageLoaderConfig } from '@angular/common';
import { Component, ViewEncapsulation } from '@angular/core';

const PATH_SEPARATOR = '/';
const DUPLICATED_PATH_SEPARATOR = PATH_SEPARATOR.repeat(2);
const FILE_EXTENSION_SEPARATOR = '.';
const PLACEHOLDER_SUFFIX = `${FILE_EXTENSION_SEPARATOR}placeholder`;
const WIDTH_SUFFIX_SEPARATOR = '-';
const WIDTH_DESCRIPTOR = 'w';

@Component({
  selector: 'app-avatar',
  imports: [NgOptimizedImage],
  viewProviders: [
    {
      provide: IMAGE_LOADER,
      useValue: ({ width, src, isPlaceholder: rawIsPlaceholder }: ImageLoaderConfig) => {
        const [fileEntry, ...basePathParts]: string[] = src.split(PATH_SEPARATOR).reverse();
        const basePath = basePathParts.reverse().join(PATH_SEPARATOR);
        const [fileExtension, ...fileNameParts]: string[] = fileEntry.split(FILE_EXTENSION_SEPARATOR).reverse();
        const fileName = fileNameParts.reverse().join(FILE_EXTENSION_SEPARATOR);
        const isPlaceholder = Boolean(rawIsPlaceholder) || typeof width !== 'number';
        const variableSuffix = isPlaceholder
          ? PLACEHOLDER_SUFFIX
          : `${WIDTH_SUFFIX_SEPARATOR}${width}${WIDTH_DESCRIPTOR}`;
        const variantFileName = `${fileName}${variableSuffix}${FILE_EXTENSION_SEPARATOR}${fileExtension}`;
        return `${PATH_SEPARATOR}${basePath}${PATH_SEPARATOR}${variantFileName}`.replaceAll(
          DUPLICATED_PATH_SEPARATOR,
          PATH_SEPARATOR
        );
      }
    }
  ],
  templateUrl: './avatar.component.html',
  encapsulation: ViewEncapsulation.None
})
export class AvatarComponent {}
