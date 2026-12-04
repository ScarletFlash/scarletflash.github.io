import { IMAGE_LOADER, NgOptimizedImage, type ImageLoaderConfig } from '@angular/common';
import { Component, ViewEncapsulation } from '@angular/core';
import { WidthVariantImageLoader } from '../../../../image-loaders/width-variant-image.loader';

@Component({
  selector: 'app-avatar',
  imports: [NgOptimizedImage],
  viewProviders: [
    {
      provide: IMAGE_LOADER,
      useValue: (imageLoaderConfig: ImageLoaderConfig) => WidthVariantImageLoader.getImageSource(imageLoaderConfig)
    }
  ],
  templateUrl: './avatar.component.html',
  encapsulation: ViewEncapsulation.None
})
export class AvatarComponent {}
