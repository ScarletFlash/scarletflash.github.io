import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CENTRE_RATIO } from '../../../../../declarations/constants/centre-ratio';
import { PRIMARY_POINTER_BUTTON } from '../../../../../declarations/constants/primary-pointer-button';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../../../declarations/constants/referral-card-by-referral';
import { EventName } from '../../../../../declarations/enums/event-name.enum';
import { ReferralLayout } from '../../../../../declarations/enums/referral-layout.enum';
import { type Referral } from '../../../../../declarations/enums/referral.enum';
import { type ReferralCard } from '../../../../../declarations/interfaces/referral-card.interface';
import { getDefaultView } from '../../../../../utilities/get-default-view.utility';
import { PageSlideService } from '../../../../services/page-slide.service';

const FULL_TURN_RADIANS = 2 * Math.PI;
const HALF_TURN_RADIANS = Math.PI;
const QUARTER_TURN_RADIANS = Math.PI / 2;
const TURN_THRESHOLD_PIXELS = 6;
const KEYBOARD_CLICK_DETAIL = 0;
const FOCUS_VISIBLE_SELECTOR = ':focus-visible';
const FIRST_STEP_INDEX = 0;
const NEXT_STEP_OFFSET = 1;
const PREVIOUS_STEP_OFFSET = -1;
const NO_STEP_OFFSET = 0;
const NO_ROTATION_RADIANS = 0;
const EXIT_SEARCH_ITERATION_COUNT = 32;
const REFERRAL_ENTRIES: readonly (readonly [Referral, ReferralCard])[] = Array.from(REFERRAL_CARD_BY_REFERRAL);
const LAST_STEP_INDEX = REFERRAL_ENTRIES.length - 1;
const VERTICAL_TURN_SUPPORT_BY_LAYOUT: Readonly<Record<ReferralLayout, boolean>> = {
  [ReferralLayout.Side]: true,
  [ReferralLayout.Bottom]: false
};
const SELECTION_ANGLE_RADIANS_BY_LAYOUT: Readonly<Record<ReferralLayout, number>> = {
  [ReferralLayout.Side]: 0,
  [ReferralLayout.Bottom]: -QUARTER_TURN_RADIANS
};

interface RingGeometry {
  readonly radius: number;
  readonly arcLength: number;
  readonly itemReach: number;
  readonly centreClientX: number;
  readonly centreClientY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

interface RingItem {
  readonly step: number;
  readonly referral: Referral;
  readonly card: ReferralCard;
  readonly translate: string;
  readonly rotationRadians: number;
}

interface RingDrag {
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly centreClientX: number;
  readonly centreClientY: number;
}

interface GetPointerAngleRadiansParameters {
  readonly ringDrag: RingDrag;
  readonly clientX: number;
  readonly clientY: number;
}

interface RingOffset {
  readonly x: number;
  readonly y: number;
}

interface GetRingOffsetParameters {
  readonly layout: ReferralLayout;
  readonly geometry: RingGeometry;
  readonly rotationRadians: number;
}

interface GetExitRotationRadiansParameters {
  readonly layout: ReferralLayout;
  readonly geometry: RingGeometry;
  readonly direction: number;
}

interface ExitSearch {
  readonly insideRotationRadians: number;
  readonly outsideRotationRadians: number;
}

interface RingPlacement {
  readonly progress: number;
  readonly layout: ReferralLayout;
  readonly geometry: RingGeometry;
  readonly firstRenderedStep: number;
  readonly lastRenderedStep: number;
}

interface GetRingItemParameters extends RingPlacement {
  readonly step: number;
}

interface CollectRingItemsParameters extends RingPlacement {
  readonly firstStep: number;
  readonly stepOffset: number;
}

@Component({
  selector: 'app-referral-ring',
  imports: [NgOptimizedImage, RouterLink],
  templateUrl: './referral-ring.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block size-(--referral-ring-size) touch-none rounded-full',
    '(pointerdown)': 'grabRing($event)'
  }
})
export class ReferralRingComponent {
  public readonly layout = input.required<ReferralLayout>();

  public readonly progress = input.required<number>();

  public readonly selectedReferral = input.required<Referral>();

  public readonly turnStart = output();

  public readonly turn = output<number>();

  public readonly turnEnd = output();

  public readonly productFocus = output<Referral>();

  private readonly arcLengthGauge = viewChild.required<ElementRef<HTMLElement>>('arcLengthGauge');

  private readonly itemSizeGauge = viewChild.required<ElementRef<HTMLElement>>('itemSizeGauge');

  private readonly geometry = signal<RingGeometry | null>(null);

  private readonly placedGeometry = computed((): RingGeometry | null => {
    const geometry = this.geometry();
    const layout = this.layout();
    if (geometry === null || layout !== ReferralLayout.Bottom) {
      return geometry;
    }

    const visibleArcLength =
      geometry.radius *
      (ReferralRingComponent.getExitRotationRadians({ layout, geometry, direction: NEXT_STEP_OFFSET }) +
        ReferralRingComponent.getExitRotationRadians({ layout, geometry, direction: PREVIOUS_STEP_OFFSET }));

    return { ...geometry, arcLength: Math.max(geometry.arcLength, visibleArcLength / REFERRAL_ENTRIES.length) };
  });

  protected readonly ringItems = computed((): readonly RingItem[] => {
    const geometry = this.placedGeometry();
    if (geometry === null) {
      return [];
    }

    const progress = this.progress();
    const layout = this.layout();
    const selectedStep = Math.round(progress);
    const placement: RingPlacement = {
      progress,
      layout,
      geometry,
      firstRenderedStep: layout === ReferralLayout.Bottom ? Number.NEGATIVE_INFINITY : FIRST_STEP_INDEX,
      lastRenderedStep: layout === ReferralLayout.Bottom ? Number.POSITIVE_INFINITY : LAST_STEP_INDEX
    };

    return ReferralRingComponent.collectRingItems({
      ...placement,
      firstStep: selectedStep - NEXT_STEP_OFFSET,
      stepOffset: PREVIOUS_STEP_OFFSET
    }).concat(
      ReferralRingComponent.collectRingItems({ ...placement, firstStep: selectedStep, stepOffset: NEXT_STEP_OFFSET })
    );
  });

  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly document = inject(DOCUMENT);

  private readonly router = inject(Router);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly activeDrag = signal<RingDrag | null>(null);

  private readonly lastPointerAngleRadians = signal<number | null>(null);

  private readonly isClickSuppressed = signal(false);

  private readonly resizeObserver = signal<ResizeObserver | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect(() => {
      this.layout();
      const resizeObserver = this.resizeObserver();
      const containingBlock = this.hostElement.offsetParent;
      if (resizeObserver === null || containingBlock === null) {
        return;
      }

      resizeObserver.observe(containingBlock);
    });

    afterNextRender(() => {
      const defaultView = getDefaultView(this.document);
      const abortController = new AbortController();
      const listenerOptions: AddEventListenerOptions = {
        passive: true,
        signal: abortController.signal
      };
      const resizeObserver = new ResizeObserver(() => {
        this.measureGeometry();
      });
      resizeObserver.observe(this.hostElement);
      resizeObserver.observe(this.arcLengthGauge().nativeElement);
      resizeObserver.observe(this.itemSizeGauge().nativeElement);
      this.resizeObserver.set(resizeObserver);
      defaultView.addEventListener(
        EventName.Resize,
        () => {
          this.measureGeometry();
        },
        listenerOptions
      );

      defaultView.addEventListener(
        EventName.PointerMove,
        (event: PointerEvent) => {
          const activeDrag = this.activeDrag();
          if (activeDrag?.pointerId !== event.pointerId || this.lastPointerAngleRadians() !== null) {
            return;
          }

          const horizontalDistance = event.clientX - activeDrag.startClientX;
          const verticalDistance = event.clientY - activeDrag.startClientY;
          if (Math.hypot(horizontalDistance, verticalDistance) < TURN_THRESHOLD_PIXELS) {
            return;
          }

          if (
            !VERTICAL_TURN_SUPPORT_BY_LAYOUT[this.layout()] &&
            Math.abs(verticalDistance) >= Math.abs(horizontalDistance)
          ) {
            this.activeDrag.set(null);
            return;
          }

          this.hostElement.setPointerCapture(event.pointerId);
          this.isClickSuppressed.set(true);
          this.lastPointerAngleRadians.set(
            ReferralRingComponent.getPointerAngleRadians({
              ringDrag: activeDrag,
              clientX: activeDrag.startClientX,
              clientY: activeDrag.startClientY
            })
          );
          this.turnStart.emit();
        },
        listenerOptions
      );
      defaultView.addEventListener(
        EventName.PointerMove,
        (event: PointerEvent) => {
          const activeDrag = this.activeDrag();
          const geometry = this.placedGeometry();
          const lastPointerAngleRadians = this.lastPointerAngleRadians();
          if (activeDrag?.pointerId !== event.pointerId || geometry === null || lastPointerAngleRadians === null) {
            return;
          }

          const pointerAngleRadians = ReferralRingComponent.getPointerAngleRadians({
            ringDrag: activeDrag,
            clientX: event.clientX,
            clientY: event.clientY
          });
          const pointerTurnRadians =
            ((pointerAngleRadians - lastPointerAngleRadians + FULL_TURN_RADIANS + HALF_TURN_RADIANS) %
              FULL_TURN_RADIANS) -
            HALF_TURN_RADIANS;
          this.lastPointerAngleRadians.set(pointerAngleRadians);
          this.turn.emit((-pointerTurnRadians * geometry.radius) / geometry.arcLength);
        },
        listenerOptions
      );
      defaultView.addEventListener(
        EventName.PointerUp,
        (event: PointerEvent) => {
          this.releaseRing(event);
        },
        listenerOptions
      );
      defaultView.addEventListener(
        EventName.PointerCancel,
        (event: PointerEvent) => {
          this.releaseRing(event);
        },
        listenerOptions
      );
      this.hostElement.addEventListener(
        EventName.Click,
        (event: MouseEvent) => {
          const isDragClick = this.isClickSuppressed() && event.detail !== KEYBOARD_CLICK_DETAIL;
          if (!isDragClick && !this.pageSlideService.isSliding() && this.router.currentNavigation() === null) {
            return;
          }

          this.isClickSuppressed.set(false);
          event.preventDefault();
          event.stopPropagation();
        },
        { capture: true, signal: abortController.signal }
      );

      destroyRef.onDestroy(() => {
        abortController.abort();
        resizeObserver.disconnect();
      });
    });
  }

  protected grabRing(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== PRIMARY_POINTER_BUTTON || this.activeDrag() !== null) {
      return;
    }

    const ringBox = this.hostElement.getBoundingClientRect();
    this.activeDrag.set({
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      centreClientX: ringBox.left + ringBox.width * CENTRE_RATIO,
      centreClientY: ringBox.top + ringBox.height * CENTRE_RATIO
    });
    this.lastPointerAngleRadians.set(null);
    this.isClickSuppressed.set(false);
  }

  protected focusProduct(referral: Referral): void {
    if (this.document.activeElement?.matches(FOCUS_VISIBLE_SELECTOR) !== true) {
      return;
    }

    this.productFocus.emit(referral);
  }

  private measureGeometry(): void {
    const defaultView = getDefaultView(this.document);
    const ringBox = this.hostElement.getBoundingClientRect();
    this.geometry.set({
      radius: ringBox.width * CENTRE_RATIO,
      arcLength: this.arcLengthGauge().nativeElement.getBoundingClientRect().width,
      itemReach: this.itemSizeGauge().nativeElement.getBoundingClientRect().width * Math.SQRT1_2,
      centreClientX: ringBox.left + ringBox.width * CENTRE_RATIO,
      centreClientY: ringBox.top + ringBox.height * CENTRE_RATIO,
      viewportWidth: defaultView.innerWidth,
      viewportHeight: defaultView.innerHeight
    });
  }

  private releaseRing(event: PointerEvent): void {
    if (this.activeDrag()?.pointerId !== event.pointerId) {
      return;
    }

    const lastPointerAngleRadians = this.lastPointerAngleRadians();
    this.activeDrag.set(null);
    this.lastPointerAngleRadians.set(null);
    if (lastPointerAngleRadians === null) {
      return;
    }

    this.turnEnd.emit();
  }

  private static getPointerAngleRadians({ ringDrag, clientX, clientY }: GetPointerAngleRadiansParameters): number {
    return Math.atan2(clientY - ringDrag.centreClientY, clientX - ringDrag.centreClientX);
  }

  private static getReferralEntry(step: number): readonly [Referral, ReferralCard] {
    const referralEntry = REFERRAL_ENTRIES.at(
      ((step % REFERRAL_ENTRIES.length) + REFERRAL_ENTRIES.length) % REFERRAL_ENTRIES.length
    );
    if (referralEntry === undefined) {
      throw new Error(`Expected the ring step [${step}] to have a referral`);
    }

    return referralEntry;
  }

  private static getRingOffset({ layout, geometry, rotationRadians }: GetRingOffsetParameters): RingOffset {
    const angleRadians = SELECTION_ANGLE_RADIANS_BY_LAYOUT[layout] + rotationRadians;

    return { x: geometry.radius * Math.cos(angleRadians), y: geometry.radius * Math.sin(angleRadians) };
  }

  private static isInsideViewport(offsetParameters: GetRingOffsetParameters): boolean {
    const { geometry } = offsetParameters;
    const offset = ReferralRingComponent.getRingOffset(offsetParameters);
    const clientX = geometry.centreClientX + offset.x;
    const clientY = geometry.centreClientY + offset.y;

    return (
      clientX >= -geometry.itemReach &&
      clientX <= geometry.viewportWidth + geometry.itemReach &&
      clientY >= -geometry.itemReach &&
      clientY <= geometry.viewportHeight + geometry.itemReach
    );
  }

  private static getExitRotationRadians({ layout, geometry, direction }: GetExitRotationRadiansParameters): number {
    return Array.from({ length: EXIT_SEARCH_ITERATION_COUNT }).reduce(
      ({ insideRotationRadians, outsideRotationRadians }: ExitSearch): ExitSearch => {
        const middleRotationRadians = (insideRotationRadians + outsideRotationRadians) * CENTRE_RATIO;

        return ReferralRingComponent.isInsideViewport({
          layout,
          geometry,
          rotationRadians: direction * middleRotationRadians
        })
          ? { insideRotationRadians: middleRotationRadians, outsideRotationRadians }
          : { insideRotationRadians, outsideRotationRadians: middleRotationRadians };
      },
      { insideRotationRadians: NO_ROTATION_RADIANS, outsideRotationRadians: HALF_TURN_RADIANS }
    ).outsideRotationRadians;
  }

  private static getRingItem({
    step,
    progress,
    layout,
    geometry,
    firstRenderedStep,
    lastRenderedStep
  }: GetRingItemParameters): RingItem | null {
    const isOutsideRenderedSteps = step < firstRenderedStep || step > lastRenderedStep;
    const rotationRadians = ((step - progress) * geometry.arcLength) / geometry.radius;
    if (
      isOutsideRenderedSteps ||
      Math.abs(rotationRadians) > HALF_TURN_RADIANS ||
      !ReferralRingComponent.isInsideViewport({ layout, geometry, rotationRadians })
    ) {
      return null;
    }

    const [referral, card] = ReferralRingComponent.getReferralEntry(step);
    const offset = ReferralRingComponent.getRingOffset({ layout, geometry, rotationRadians });

    return { step, referral, card, translate: `${offset.x}px ${offset.y}px`, rotationRadians };
  }

  private static collectRingItems({
    firstStep,
    stepOffset,
    ...placement
  }: CollectRingItemsParameters): readonly RingItem[] {
    const ringItem = ReferralRingComponent.getRingItem({ ...placement, step: firstStep });
    if (ringItem === null) {
      return [];
    }

    const remainingRingItems = ReferralRingComponent.collectRingItems({
      ...placement,
      firstStep: firstStep + stepOffset,
      stepOffset
    });

    return stepOffset < NO_STEP_OFFSET ? remainingRingItems.concat(ringItem) : [ringItem].concat(remainingRingItems);
  }
}
