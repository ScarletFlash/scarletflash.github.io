import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CENTRE_RATIO } from '../../../../../declarations/constants/centre-ratio';
import { PRIMARY_POINTER_BUTTON } from '../../../../../declarations/constants/primary-pointer-button';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../../../declarations/constants/referral-card-by-referral';
import { EventName } from '../../../../../declarations/enums/event-name.enum';
import { type Referral } from '../../../../../declarations/enums/referral.enum';
import { type ReferralCard } from '../../../../../declarations/interfaces/referral-card.interface';
import { getDefaultView } from '../../../../../utilities/get-default-view.utility';
import { PageSlideService } from '../../../../services/page-slide.service';

const PRODUCT_ANGLE_DEGREES = 30;
const HALF_TURN_DEGREES = 180;
const FULL_TURN_DEGREES = 360;
const DEGREES_PER_RADIAN = HALF_TURN_DEGREES / Math.PI;
const TURN_THRESHOLD_PIXELS = 6;
const KEYBOARD_CLICK_DETAIL = 0;
const FOCUS_VISIBLE_SELECTOR = ':focus-visible';

interface RingProduct {
  readonly referral: Referral;
  readonly card: ReferralCard;
  readonly angleDegrees: number;
}

interface RingDrag {
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly centreClientX: number;
  readonly centreClientY: number;
}

interface GetPointerAngleDegreesParameters {
  readonly ringDrag: RingDrag;
  readonly clientX: number;
  readonly clientY: number;
}

const RING_PRODUCTS: readonly RingProduct[] = Array.from(
  REFERRAL_CARD_BY_REFERRAL,
  ([referral, card]: readonly [Referral, ReferralCard], index: number): RingProduct => ({
    referral,
    card,
    angleDegrees: index * PRODUCT_ANGLE_DEGREES
  })
);

const getPointerAngleDegrees = ({ ringDrag, clientX, clientY }: GetPointerAngleDegreesParameters): number =>
  Math.atan2(clientY - ringDrag.centreClientY, clientX - ringDrag.centreClientX) * DEGREES_PER_RADIAN;

@Component({
  selector: 'app-referral-ring',
  imports: [NgOptimizedImage, RouterLink],
  templateUrl: './referral-ring.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block size-[140svh] touch-none rounded-full',
    '(pointerdown)': 'grabRing($event)'
  }
})
export class ReferralRingComponent {
  public readonly progress = input.required<number>();

  public readonly selectedReferral = input.required<Referral>();

  public readonly turnStart = output();

  public readonly turn = output<number>();

  public readonly turnEnd = output();

  public readonly productFocus = output<Referral>();

  protected readonly ringProducts = RING_PRODUCTS;

  protected readonly rotationDegrees = computed(() => -this.progress() * PRODUCT_ANGLE_DEGREES);

  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly document = inject(DOCUMENT);

  private readonly router = inject(Router);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly activeDrag = signal<RingDrag | null>(null);

  private readonly lastPointerAngleDegrees = signal<number | null>(null);

  private readonly isClickSuppressed = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const defaultView = getDefaultView(this.document);
      const abortController = new AbortController();
      const listenerOptions: AddEventListenerOptions = {
        passive: true,
        signal: abortController.signal
      };
      defaultView.addEventListener(
        EventName.PointerMove,
        (event: PointerEvent) => {
          const activeDrag = this.activeDrag();
          if (activeDrag?.pointerId !== event.pointerId) {
            return;
          }

          const lastPointerAngleDegrees = this.lastPointerAngleDegrees();
          if (
            lastPointerAngleDegrees === null &&
            Math.hypot(event.clientX - activeDrag.startClientX, event.clientY - activeDrag.startClientY) <
              TURN_THRESHOLD_PIXELS
          ) {
            return;
          }

          if (lastPointerAngleDegrees === null) {
            this.hostElement.setPointerCapture(event.pointerId);
            this.isClickSuppressed.set(true);
          }

          const pointerAngleDegrees = getPointerAngleDegrees({
            ringDrag: activeDrag,
            clientX: event.clientX,
            clientY: event.clientY
          });
          const previousPointerAngleDegrees =
            lastPointerAngleDegrees ??
            getPointerAngleDegrees({
              ringDrag: activeDrag,
              clientX: activeDrag.startClientX,
              clientY: activeDrag.startClientY
            });
          const pointerTurnDegrees =
            ((pointerAngleDegrees - previousPointerAngleDegrees + FULL_TURN_DEGREES + HALF_TURN_DEGREES) %
              FULL_TURN_DEGREES) -
            HALF_TURN_DEGREES;
          this.lastPointerAngleDegrees.set(pointerAngleDegrees);
          this.turn.emit(-pointerTurnDegrees / PRODUCT_ANGLE_DEGREES);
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
    this.lastPointerAngleDegrees.set(null);
    this.isClickSuppressed.set(false);
    this.turnStart.emit();
  }

  protected focusProduct(referral: Referral): void {
    if (this.document.activeElement?.matches(FOCUS_VISIBLE_SELECTOR) !== true) {
      return;
    }

    this.productFocus.emit(referral);
  }

  private releaseRing(event: PointerEvent): void {
    if (this.activeDrag()?.pointerId !== event.pointerId) {
      return;
    }

    this.activeDrag.set(null);
    this.lastPointerAngleDegrees.set(null);
    this.turnEnd.emit();
  }
}
