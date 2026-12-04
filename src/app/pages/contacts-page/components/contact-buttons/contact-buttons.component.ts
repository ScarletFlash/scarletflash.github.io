import {
  ChangeDetectorRef,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  Renderer2,
  RendererStyleFlags2,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren
} from '@angular/core';
import {
  NativeAnimation,
  animate,
  cancelFrame,
  frame,
  millisecondsToSeconds,
  secondsToMilliseconds,
  stagger,
  type AnimationPlaybackControls,
  type AnimationPlaybackControlsWithThen,
  type BezierDefinition,
  type DynamicOption
} from 'motion';
import { CENTRE_RATIO } from '../../../../../declarations/constants/centre-ratio';
import { CSS_VALUE_SEPARATOR } from '../../../../../declarations/constants/css-value-separator';
import { EASE_OUT_CUBIC } from '../../../../../declarations/constants/ease-out-cubic';
import { ZERO_LENGTH } from '../../../../../declarations/constants/zero-length';
import { Opacity } from '../../../../../declarations/enums/opacity.enum';
import { type ContactButton } from '../../../../../declarations/interfaces/contact-button.interface';
import { type PageSlideExitParticipant } from '../../../../../declarations/interfaces/page-slide-exit-participant.interface';
import { type PageSlideExitPreparation } from '../../../../../declarations/interfaces/page-slide-exit-preparation.interface';
import { type PageSlideExit } from '../../../../../declarations/interfaces/page-slide-exit.interface';
import { getDefaultView } from '../../../../../utilities/get-default-view.utility';
import { getPixelLength } from '../../../../../utilities/get-pixel-length.utility';
import { getReducedMotionMediaQueryList } from '../../../../../utilities/get-reduced-motion-media-query-list.utility';
import { ContactButtonComponent } from '../../../../components/contact-button/contact-button.component';
import { PageSlideService } from '../../../../services/page-slide.service';

const SINGLE_COLUMN_COUNT = 1;
const COLUMN_LIMIT_PROPERTY = '--contact-column-limit';
const DECIMAL_RADIX = 10;
const ROW_BUTTON_WIDTH_FACTOR = 1.5;
const EXIT_EASING: BezierDefinition = [0.32, 0, 0.67, 0];
const FULL_TIME_SCALE = 1;
const ENTRANCE_DURATION_SECONDS = 0.45;
const ENTRANCE_DELAY_INTERVAL_SECONDS = 0.075;
const ENTRANCE_DEPTH_PIXELS = -240;
const SCREEN_PLANE_DEPTH_PIXELS = 0;
const LAYOUT_DURATION_SECONDS = 0.3;
const NO_OFFSET = 0;

const enum StyleProperty {
  ElementOpacity = 'opacity',
  Transform = 'transform',
  Width = 'width',
  Height = 'height',
  WidthOffset = '--layout-width-offset',
  HeightOffset = '--layout-height-offset'
}

const OFFSET_WIDTH = `calc(100% + var(${StyleProperty.WidthOffset}))`;
const OFFSET_HEIGHT = `calc(100% + var(${StyleProperty.HeightOffset}))`;

interface Layout {
  readonly columnCount: number;
  readonly naturalWidth: number;
}

interface LayoutBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface LayoutBoxParameters {
  readonly element: HTMLElement;
  readonly listBox: DOMRect;
}

interface ExitItem {
  readonly perspectiveOffsetX: number;
  readonly perspectiveOffsetY: number;
  readonly perspective: string;
  readonly delaySeconds: number;
}

interface DepthTransformParameters {
  readonly exitItem: ExitItem;
  readonly depthPixels: number;
}

@Component({
  selector: 'app-contact-buttons',
  imports: [ContactButtonComponent],
  templateUrl: './contact-buttons.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class ContactButtonsComponent implements PageSlideExitParticipant {
  public readonly contacts = input.required<readonly ContactButton[]>();

  protected readonly columnCount = linkedSignal(() => this.contacts().length);

  protected readonly isWrapped = computed(() => this.columnCount() < this.contacts().length);

  protected readonly columnWidth = computed(() => {
    const naturalWidth = this.naturalWidth();
    if (naturalWidth === null || this.isWrapped()) {
      return null;
    }

    return getPixelLength(naturalWidth * ROW_BUTTON_WIDTH_FACTOR);
  });

  private readonly naturalWidth = signal<number | null>(null);

  private readonly list = viewChild.required<ElementRef<HTMLUListElement>>('list');

  private readonly listItems = viewChildren<ElementRef<HTMLLIElement>>('listItem');

  private readonly buttons = viewChildren(ContactButtonComponent);

  private readonly componentElementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly errorHandler = inject(ErrorHandler);

  private readonly renderer = inject(Renderer2);

  private readonly document = inject(DOCUMENT);

  private layoutAnimations: readonly AnimationPlaybackControlsWithThen[] = [];

  private entranceAnimations: readonly AnimationPlaybackControlsWithThen[] = [];

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.pageSlideService.addExitParticipant(this);
    destroyRef.onDestroy(() => {
      this.pageSlideService.removeExitParticipant(this);
    });

    afterNextRender(() => {
      this.applyLayout(this.getMeasuredLayout());

      const layoutUpdate = this.updateLayout.bind(this);
      const resizeObserver = new ResizeObserver(() => {
        frame.setup(layoutUpdate);
      });
      resizeObserver.observe(this.componentElementRef.nativeElement);
      this.buttons().forEach((button: ContactButtonComponent) => {
        button.observeNaturalWidth(resizeObserver);
      });

      destroyRef.onDestroy(() => {
        resizeObserver.disconnect();
        cancelFrame(layoutUpdate);
      });

      if (!this.pageSlideService.isSliding() || getReducedMotionMediaQueryList(this.document).matches) {
        return;
      }

      const entranceAnimation = animate(
        this.getListItemElements(),
        { opacity: [Opacity.Hidden, Opacity.Visible], z: [ENTRANCE_DEPTH_PIXELS, SCREEN_PLANE_DEPTH_PIXELS] },
        { duration: ENTRANCE_DURATION_SECONDS, ease: EASE_OUT_CUBIC, delay: this.getEntranceStagger() }
      );
      this.entranceAnimations = [entranceAnimation];
      entranceAnimation.finished.catch((error: unknown) => {
        this.errorHandler.handleError(error);
      });
    });
  }

  public prepareExit(): PageSlideExitPreparation {
    this.entranceAnimations.concat(this.layoutAnimations).forEach((animation: AnimationPlaybackControlsWithThen) => {
      animation.complete();
    });
    const listItemElements = this.getListItemElements();
    listItemElements.forEach((element: HTMLLIElement) => {
      this.clearLayoutStyle(element);
    });
    const entranceStagger = this.getEntranceStagger();
    const entranceDelays = listItemElements.map((_: HTMLLIElement, index: number) =>
      entranceStagger(index, listItemElements.length)
    );
    const lastEntranceDelaySeconds = ContactButtonsComponent.getLargestValue(entranceDelays);
    const listElement = this.list().nativeElement;
    const listBox = listElement.getBoundingClientRect();
    const listStyle = getDefaultView(this.document).getComputedStyle(listElement);
    const [perspectiveOriginX, perspectiveOriginY] = listStyle.perspectiveOrigin
      .split(CSS_VALUE_SEPARATOR)
      .map(Number.parseFloat);
    const exitItems = listItemElements.map((element: HTMLLIElement, index: number): ExitItem => {
      const box = element.getBoundingClientRect();

      return {
        perspectiveOffsetX: listBox.left + perspectiveOriginX - (box.left + box.width * CENTRE_RATIO),
        perspectiveOffsetY: listBox.top + perspectiveOriginY - (box.top + box.height * CENTRE_RATIO),
        perspective: listStyle.perspective,
        delaySeconds: lastEntranceDelaySeconds - entranceDelays[index]
      };
    });

    return {
      elements: listItemElements,
      play: (exit: PageSlideExit): readonly AnimationPlaybackControls[] => {
        const timeScale = Math.min(
          FULL_TIME_SCALE,
          millisecondsToSeconds(exit.durationMilliseconds) / (ENTRANCE_DURATION_SECONDS + lastEntranceDelaySeconds)
        );

        return exit.oldImages.flatMap((oldImage: string, index: number) => {
          const exitItem = exitItems[index];
          const exitTiming = {
            element: this.document.documentElement,
            pseudoElement: oldImage,
            duration: secondsToMilliseconds(ENTRANCE_DURATION_SECONDS * timeScale),
            delay: secondsToMilliseconds(exitItem.delaySeconds * timeScale),
            ease: EXIT_EASING
          };
          const exitAnimations = [
            new NativeAnimation({
              ...exitTiming,
              name: StyleProperty.ElementOpacity,
              keyframes: [Opacity.Visible, Opacity.Hidden]
            }),
            new NativeAnimation({
              ...exitTiming,
              name: StyleProperty.Transform,
              keyframes: [
                ContactButtonsComponent.getDepthTransform({ exitItem, depthPixels: SCREEN_PLANE_DEPTH_PIXELS }),
                ContactButtonsComponent.getDepthTransform({ exitItem, depthPixels: ENTRANCE_DEPTH_PIXELS })
              ]
            })
          ];
          exitAnimations.forEach((exitAnimation: NativeAnimation<number | string>) => {
            exitAnimation.finished.catch((error: unknown) => {
              this.errorHandler.handleError(error);
            });
          });

          return exitAnimations;
        });
      }
    };
  }

  private updateLayout(): void {
    const layout = this.getMeasuredLayout();
    if (
      layout.columnCount === this.columnCount() ||
      this.pageSlideService.isSliding() ||
      getReducedMotionMediaQueryList(this.document).matches
    ) {
      this.applyLayout(layout);
      return;
    }

    const listItemElements = this.getListItemElements();
    const listElement = this.list().nativeElement;
    const previousListBox = listElement.getBoundingClientRect();
    const previousBoxes = listItemElements.map((element: HTMLLIElement) =>
      ContactButtonsComponent.getLayoutBox({ element, listBox: previousListBox })
    );
    this.layoutAnimations.forEach((animation: AnimationPlaybackControlsWithThen) => {
      animation.stop();
    });
    listItemElements.forEach((element: HTMLLIElement) => {
      this.clearLayoutStyle(element);
    });
    this.applyLayout(layout);
    this.changeDetectorRef.detectChanges();
    const currentListBox = listElement.getBoundingClientRect();
    this.layoutAnimations = listItemElements.map((element: HTMLLIElement, index: number) => {
      const previousBox = previousBoxes[index];
      const currentBox = ContactButtonsComponent.getLayoutBox({ element, listBox: currentListBox });
      const widthOffset = getPixelLength(previousBox.width - currentBox.width);
      const heightOffset = getPixelLength(previousBox.height - currentBox.height);
      this.renderer.setStyle(element, StyleProperty.WidthOffset, widthOffset, RendererStyleFlags2.DashCase);
      this.renderer.setStyle(element, StyleProperty.HeightOffset, heightOffset, RendererStyleFlags2.DashCase);
      this.renderer.setStyle(element, StyleProperty.Width, OFFSET_WIDTH);
      this.renderer.setStyle(element, StyleProperty.Height, OFFSET_HEIGHT);
      const layoutAnimation = animate(
        element,
        {
          x: [previousBox.left - currentBox.left, NO_OFFSET],
          y: [previousBox.top - currentBox.top, NO_OFFSET],
          [StyleProperty.WidthOffset]: [widthOffset, ZERO_LENGTH],
          [StyleProperty.HeightOffset]: [heightOffset, ZERO_LENGTH]
        },
        { duration: LAYOUT_DURATION_SECONDS, ease: EASE_OUT_CUBIC }
      );
      layoutAnimation.finished
        .then(() => {
          this.clearLayoutStyle(element);
        })
        .catch((error: unknown) => {
          this.errorHandler.handleError(error);
        });

      return layoutAnimation;
    });
  }

  private getEntranceStagger(): DynamicOption<number> {
    const columnCount = this.columnCount();
    const rowCount = Math.ceil(this.contacts().length / columnCount);
    const bottomLeftIndex = (rowCount - 1) * columnCount;

    return stagger(ENTRANCE_DELAY_INTERVAL_SECONDS, { grid: [columnCount, rowCount], from: bottomLeftIndex });
  }

  private getListItemElements(): HTMLLIElement[] {
    return this.listItems().map((listItem: ElementRef<HTMLLIElement>) => listItem.nativeElement);
  }

  private clearLayoutStyle(element: HTMLLIElement): void {
    this.renderer.removeStyle(element, StyleProperty.Transform);
    this.renderer.removeStyle(element, StyleProperty.Width);
    this.renderer.removeStyle(element, StyleProperty.Height);
    this.renderer.removeStyle(element, StyleProperty.WidthOffset, RendererStyleFlags2.DashCase);
    this.renderer.removeStyle(element, StyleProperty.HeightOffset, RendererStyleFlags2.DashCase);
  }

  private applyLayout(layout: Layout): void {
    this.columnCount.set(layout.columnCount);
    this.naturalWidth.set(layout.naturalWidth);
  }

  private getMeasuredLayout(): Layout {
    const naturalWidth = ContactButtonsComponent.getLargestValue(
      this.buttons().map((button: ContactButtonComponent) => button.getNaturalWidth())
    );
    const defaultView = getDefaultView(this.document);
    const listStyle = defaultView.getComputedStyle(this.list().nativeElement);
    const columnLimit = Number.parseInt(listStyle.getPropertyValue(COLUMN_LIMIT_PROPERTY), DECIMAL_RADIX);
    const columnGap = Number.parseFloat(listStyle.columnGap);
    const availableWidth = Number.parseFloat(
      defaultView.getComputedStyle(this.componentElementRef.nativeElement).width
    );
    const itemCount = this.contacts().length;
    const columnCount =
      Array.from({ length: itemCount }, (_: unknown, index: number) => itemCount - index).find(
        (candidateColumnCount: number) => {
          const columnWidth =
            candidateColumnCount === itemCount ? naturalWidth * ROW_BUTTON_WIDTH_FACTOR : naturalWidth;

          return (
            !(candidateColumnCount > columnLimit) &&
            itemCount % candidateColumnCount === 0 &&
            candidateColumnCount * (columnWidth + columnGap) - columnGap <= availableWidth
          );
        }
      ) ?? SINGLE_COLUMN_COUNT;

    return { columnCount, naturalWidth };
  }

  private static getLargestValue(values: readonly number[]): number {
    return values.reduce(
      (largestValue: number, value: number) => Math.max(largestValue, value),
      Number.NEGATIVE_INFINITY
    );
  }

  private static getLayoutBox({ element, listBox }: LayoutBoxParameters): LayoutBox {
    const translation = new DOMMatrixReadOnly(
      getDefaultView(element.ownerDocument).getComputedStyle(element).transform
    );

    return {
      left: listBox.left + element.offsetLeft + translation.m41,
      top: listBox.top + element.offsetTop + translation.m42,
      width: element.offsetWidth,
      height: element.offsetHeight
    };
  }

  private static getDepthTransform({ exitItem, depthPixels }: DepthTransformParameters): string {
    return `translate(${getPixelLength(exitItem.perspectiveOffsetX)}, ${getPixelLength(exitItem.perspectiveOffsetY)}) perspective(${exitItem.perspective}) translateZ(${getPixelLength(depthPixels)}) translate(${getPixelLength(-exitItem.perspectiveOffsetX)}, ${getPixelLength(-exitItem.perspectiveOffsetY)})`;
  }
}
