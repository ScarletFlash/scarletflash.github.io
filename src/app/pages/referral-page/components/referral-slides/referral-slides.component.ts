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
import { REFERRAL_SLIDE_IMAGE_WIDTHS } from '../../../../../declarations/constants/referral-slide-image-widths';
import { type ColorScheme } from '../../../../../declarations/enums/color-scheme.enum';
import { Opacity } from '../../../../../declarations/enums/opacity.enum';
import { type ReferralSlide } from '../../../../../declarations/interfaces/referral-slide.interface';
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
const MINIMUM_SHUFFLED_SLIDE_COUNT = 2;
const FRONT_STACK_POSITION = 0;

interface SlideSource {
  readonly colorScheme: ColorScheme;
  readonly src: string;
  readonly isDefault: boolean;
}

interface StackSlide {
  readonly slide: ReferralSlide;
  readonly sources: readonly SlideSource[];
  readonly position: number;
  readonly isEntering: boolean;
}

@Component({
  selector: 'app-referral-slides',
  imports: [NgOptimizedImage],
  viewProviders: [
    {
      provide: IMAGE_LOADER,
      useValue: (imageLoaderConfig: ImageLoaderConfig) => WidthVariantImageLoader.getImageSource(imageLoaderConfig)
    }
  ],
  templateUrl: './referral-slides.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'grid perspective-distant',
    '[style.max-width.px]': 'maximumWidth()',
    '(pointerenter)': 'pauseShuffle()',
    '(pointerleave)': 'resumeShuffle()'
  }
})
export class ReferralSlidesComponent {
  public readonly slides = input.required<readonly ReferralSlide[]>();

  protected readonly slideWidths = getWidthDescriptors(REFERRAL_SLIDE_IMAGE_WIDTHS);

  protected readonly maximumWidth = computed(() =>
    Math.max(...this.slides().map((slide: ReferralSlide) => slide.width))
  );

  private readonly stackOrder = linkedSignal({
    source: this.slides,
    computation: (slides: readonly ReferralSlide[]): readonly number[] =>
      slides.map((_: ReferralSlide, slideIndex: number) => slideIndex)
  });

  private readonly fallingSlideIndex = signal<number | null>(null);

  private readonly risingSlideIndex = signal<number | null>(null);

  protected readonly stackSlides = computed((): readonly StackSlide[] => {
    const stackOrder = this.stackOrder();
    const fallingSlideIndex = this.fallingSlideIndex();
    const risingSlideIndex = this.risingSlideIndex();

    return this.slides().map((slide: ReferralSlide, slideIndex: number): StackSlide => ({
      slide,
      sources: COLOR_SCHEMES.map((colorScheme: ColorScheme): SlideSource => ({
        colorScheme,
        src: slide.srcByColorScheme[colorScheme],
        isDefault: colorScheme === DEFAULT_COLOR_SCHEME
      })),
      position: slideIndex === fallingSlideIndex ? FRONT_STACK_POSITION : stackOrder.indexOf(slideIndex),
      isEntering: slideIndex === risingSlideIndex
    }));
  });

  private readonly slideFrames = viewChildren<ElementRef<HTMLElement>>('slideFrame');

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
    const [frontSlideIndex, ...backSlideIndexes] = this.stackOrder();
    const frontSlideFrame = this.slideFrames().at(frontSlideIndex);
    if (
      frontSlideFrame === undefined ||
      backSlideIndexes.length < MINIMUM_SHUFFLED_SLIDE_COUNT - 1 ||
      this.isShufflePaused() ||
      this.fallingSlideIndex() !== null ||
      this.risingSlideIndex() !== null ||
      getReducedMotionMediaQueryList(this.document).matches
    ) {
      return;
    }

    this.fallingSlideIndex.set(frontSlideIndex);
    this.stackOrder.set(backSlideIndexes.concat(frontSlideIndex));
    await animate(
      frontSlideFrame.nativeElement,
      {
        opacity: [Opacity.Visible, Opacity.Hidden],
        y: [RESTING_OFFSET, FALL_DROP],
        z: [RESTING_DEPTH_PIXELS, FALL_DEPTH_PIXELS],
        rotateX: [RESTING_TILT_DEGREES, FALL_TILT_DEGREES]
      },
      { duration: FALL_DURATION_SECONDS, ease: 'easeIn' }
    );
    this.risingSlideIndex.set(frontSlideIndex);
    this.fallingSlideIndex.set(null);
    await animate(
      frontSlideFrame.nativeElement,
      {
        opacity: [Opacity.Hidden, Opacity.Visible],
        scale: [RISE_SCALE, RESTING_SCALE],
        y: [RESTING_OFFSET, RESTING_OFFSET],
        z: [RESTING_DEPTH_PIXELS, RESTING_DEPTH_PIXELS],
        rotateX: [RESTING_TILT_DEGREES, RESTING_TILT_DEGREES]
      },
      { duration: RISE_DURATION_SECONDS, ease: 'easeOut' }
    );
    this.risingSlideIndex.set(null);
  }
}
