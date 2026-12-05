import { IMAGE_LOADER, NgOptimizedImage, type ImageLoaderConfig } from '@angular/common';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ErrorHandler,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChildren,
  type ElementRef
} from '@angular/core';
import { animate } from 'motion';
import { COLOR_SCHEMES } from '../../../../../declarations/constants/color-schemes';
import { DEFAULT_COLOR_SCHEME } from '../../../../../declarations/constants/default-color-scheme';
import { REFERRAL_PHOTO_IMAGE_WIDTHS } from '../../../../../declarations/constants/referral-photo-image-widths';
import { type ColorScheme } from '../../../../../declarations/enums/color-scheme.enum';
import { Opacity } from '../../../../../declarations/enums/opacity.enum';
import { type ReferralPhoto } from '../../../../../declarations/interfaces/referral-photo.interface';
import { getDefaultView } from '../../../../../utilities/get-default-view.utility';
import { getReducedMotionMediaQueryList } from '../../../../../utilities/get-reduced-motion-media-query-list.utility';
import { getWidthDescriptors } from '../../../../../utilities/get-width-descriptors.utility';
import { WidthVariantImageLoader } from '../../../../image-loaders/width-variant-image.loader';

const SHUFFLE_INTERVAL_MILLISECONDS = 4000;
const FALL_DURATION_SECONDS = 0.6;
const RISE_DURATION_SECONDS = 0.5;
const FALL_DEPTH_PIXELS = 240;
const FALL_DROP = '35%';
const FALL_TILT_DEGREES = -30;
const RISE_SCALE = 0.85;
const RESTING_SCALE = 1;
const RESTING_OFFSET = '0%';
const RESTING_DEPTH_PIXELS = 0;
const RESTING_TILT_DEGREES = 0;
const MINIMUM_SHUFFLED_PHOTO_COUNT = 2;
const FRONT_STACK_POSITION = 0;

interface PhotoSource {
  readonly colorScheme: ColorScheme;
  readonly src: string;
  readonly isDefault: boolean;
}

interface StackPhoto {
  readonly photo: ReferralPhoto;
  readonly sources: readonly PhotoSource[];
  readonly position: number;
  readonly isEntering: boolean;
}

@Component({
  selector: 'app-referral-photos',
  imports: [NgOptimizedImage],
  viewProviders: [
    {
      provide: IMAGE_LOADER,
      useValue: (imageLoaderConfig: ImageLoaderConfig) => WidthVariantImageLoader.getImageSource(imageLoaderConfig)
    }
  ],
  templateUrl: './referral-photos.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'grid perspective-distant',
    '[style.max-width.px]': 'maximumWidth()',
    '(pointerenter)': 'pauseShuffle()',
    '(pointerleave)': 'resumeShuffle()'
  }
})
export class ReferralPhotosComponent {
  public readonly photos = input.required<readonly ReferralPhoto[]>();

  protected readonly photoWidths = getWidthDescriptors(REFERRAL_PHOTO_IMAGE_WIDTHS);

  protected readonly maximumWidth = computed(() =>
    Math.max(...this.photos().map((photo: ReferralPhoto) => photo.width))
  );

  private readonly stackOrder = linkedSignal({
    source: this.photos,
    computation: (photos: readonly ReferralPhoto[]): readonly number[] =>
      photos.map((_: ReferralPhoto, photoIndex: number) => photoIndex)
  });

  private readonly fallingPhotoIndex = signal<number | null>(null);

  private readonly risingPhotoIndex = signal<number | null>(null);

  protected readonly stackPhotos = computed((): readonly StackPhoto[] => {
    const stackOrder = this.stackOrder();
    const fallingPhotoIndex = this.fallingPhotoIndex();
    const risingPhotoIndex = this.risingPhotoIndex();

    return this.photos().map((photo: ReferralPhoto, photoIndex: number): StackPhoto => ({
      photo,
      sources: COLOR_SCHEMES.map((colorScheme: ColorScheme): PhotoSource => ({
        colorScheme,
        src: photo.srcByColorScheme[colorScheme],
        isDefault: colorScheme === DEFAULT_COLOR_SCHEME
      })),
      position: photoIndex === fallingPhotoIndex ? FRONT_STACK_POSITION : stackOrder.indexOf(photoIndex),
      isEntering: photoIndex === risingPhotoIndex
    }));
  });

  private readonly photoFrames = viewChildren<ElementRef<HTMLElement>>('photoFrame');

  private readonly isShufflePaused = signal(false);

  private readonly document = inject(DOCUMENT);

  private readonly errorHandler = inject(ErrorHandler);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const defaultView = getDefaultView(this.document);
      const shuffleIntervalId = defaultView.setInterval(() => {
        this.shuffle().catch((error: unknown) => {
          this.errorHandler.handleError(error);
        });
      }, SHUFFLE_INTERVAL_MILLISECONDS);

      destroyRef.onDestroy(() => {
        defaultView.clearInterval(shuffleIntervalId);
      });
    });
  }

  protected pauseShuffle(): void {
    this.isShufflePaused.set(true);
  }

  protected resumeShuffle(): void {
    this.isShufflePaused.set(false);
  }

  private async shuffle(): Promise<void> {
    const [frontPhotoIndex, ...backPhotoIndexes] = this.stackOrder();
    const frontPhotoFrame = this.photoFrames().at(frontPhotoIndex);
    if (
      frontPhotoFrame === undefined ||
      backPhotoIndexes.length < MINIMUM_SHUFFLED_PHOTO_COUNT - 1 ||
      this.isShufflePaused() ||
      this.fallingPhotoIndex() !== null ||
      this.risingPhotoIndex() !== null ||
      getReducedMotionMediaQueryList(this.document).matches
    ) {
      return;
    }

    this.fallingPhotoIndex.set(frontPhotoIndex);
    this.stackOrder.set(backPhotoIndexes.concat(frontPhotoIndex));
    await animate(
      frontPhotoFrame.nativeElement,
      {
        opacity: [Opacity.Visible, Opacity.Hidden],
        y: [RESTING_OFFSET, FALL_DROP],
        z: [RESTING_DEPTH_PIXELS, FALL_DEPTH_PIXELS],
        rotateX: [RESTING_TILT_DEGREES, FALL_TILT_DEGREES]
      },
      { duration: FALL_DURATION_SECONDS, ease: 'easeIn' }
    );
    this.risingPhotoIndex.set(frontPhotoIndex);
    this.fallingPhotoIndex.set(null);
    await animate(
      frontPhotoFrame.nativeElement,
      {
        opacity: [Opacity.Hidden, Opacity.Visible],
        scale: [RISE_SCALE, RESTING_SCALE],
        y: [RESTING_OFFSET, RESTING_OFFSET],
        z: [RESTING_DEPTH_PIXELS, RESTING_DEPTH_PIXELS],
        rotateX: [RESTING_TILT_DEGREES, RESTING_TILT_DEGREES]
      },
      { duration: RISE_DURATION_SECONDS, ease: 'easeOut' }
    );
    this.risingPhotoIndex.set(null);
  }
}
