import {
  Component,
  DOCUMENT,
  DestroyRef,
  ErrorHandler,
  Renderer2,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
  type ElementRef
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, type ParamMap } from '@angular/router';
import { Debouncer } from '@tanstack/pacer';
import { type } from 'arktype';
import {
  animate,
  easeInOut,
  millisecondsToSeconds,
  type AnimationPlaybackControlsWithThen,
  type EasingFunction
} from 'motion';
import { map, skip } from 'rxjs';
import { FIRST_REFERRAL_INDEX } from '../../../declarations/constants/first-referral-index';
import { LAST_REFERRAL_INDEX } from '../../../declarations/constants/last-referral-index';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../declarations/constants/referral-card-by-referral';
import { REFERRALS } from '../../../declarations/constants/referrals';
import { DocumentElementClass } from '../../../declarations/enums/document-element-class.enum';
import { EventName } from '../../../declarations/enums/event-name.enum';
import { ReferralLayout } from '../../../declarations/enums/referral-layout.enum';
import { type Referral } from '../../../declarations/enums/referral.enum';
import { RouteParameter } from '../../../declarations/enums/route-parameter.enum';
import { type PageEdgeStop } from '../../../declarations/interfaces/page-edge-stop.interface';
import { type ReferralCard } from '../../../declarations/interfaces/referral-card.interface';
import { validateReferral } from '../../../declarations/validators/validate-referral.validator';
import { getClampedValue } from '../../../utilities/get-clamped-value.utility';
import { getDefaultView } from '../../../utilities/get-default-view.utility';
import { getReducedMotionMediaQueryList } from '../../../utilities/get-reduced-motion-media-query-list.utility';
import { getScrollMeasurement } from '../../../utilities/get-scroll-measurement.utility';
import { PageEdgeGestureService } from '../../services/page-edge-gesture.service';
import { PageSlideService } from '../../services/page-slide.service';
import { ReferralInformationComponent } from './components/referral-information/referral-information.component';
import { ReferralPhotosComponent } from './components/referral-photos/referral-photos.component';
import { ReferralRingComponent } from './components/referral-ring/referral-ring.component';

const SCROLL_IDLE_DEBOUNCE_TIME_MILLISECONDS = 150;
const SCROLL_POSITION_TOLERANCE_PIXELS = 1;
const MAXIMUM_RING_EXCURSION_PROGRESS = 0.25;
const SOFT_DECELERATION_DURATION_MILLISECONDS = 250;
const RECOVERY_DURATION_MILLISECONDS = 500;
const DECELERATION_MINIMUM_SPEED_PIXELS_PER_MILLISECOND = 0.05;
const DECELERATION_INITIAL_SLOPE = 2;
const EXCURSION_START_TIME = 0;
const EXCURSION_END_TIME = 1;
const NO_EXCURSION = 0;
const REFERRAL_CYCLE_COUNT = 7;
const MIDDLE_CYCLE_INDEX = Math.floor(REFERRAL_CYCLE_COUNT / 2);
const HALF_REFERRAL_COUNT = Math.floor(REFERRALS.length / 2);
const NO_TRACK_WIDTH = 0;
const CYCLE_STEPS: readonly number[] = Array.from(
  { length: REFERRALS.length * REFERRAL_CYCLE_COUNT },
  (_: unknown, cycleStep: number) => cycleStep
);
const STEP_INDEX_BY_REFERRAL: ReadonlyMap<Referral, number> = new Map<Referral, number>(
  REFERRALS.map((referral: Referral, index: number) => [referral, index])
);

const validateActivatedRoute = type.instanceOf(ActivatedRoute);

interface GetExcursionParameters {
  readonly from: number;
  readonly velocityPerMillisecond: number;
  readonly maximumDepth: number;
}

interface ScrollToPositionParameters {
  readonly position: number;
  readonly behavior: ScrollBehavior;
}

interface Excursion {
  readonly keyframes: number[];
  readonly duration: number;
  readonly times: number[];
  readonly ease: EasingFunction[];
}

@Component({
  selector: 'app-referral-page',
  imports: [ReferralRingComponent, ReferralInformationComponent, ReferralPhotosComponent],
  templateUrl: './referral-page.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class ReferralPageComponent {
  private readonly activatedRoute = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly renderer = inject(Renderer2);

  private readonly document = inject(DOCUMENT);

  private readonly errorHandler = inject(ErrorHandler);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly pageEdgeGestureService = inject(PageEdgeGestureService);

  private readonly steps = viewChildren<ElementRef<HTMLElement>>('step');

  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  private readonly productReferralChanges = validateActivatedRoute
    .assert(this.activatedRoute.firstChild)
    .paramMap.pipe(map((parameterMap: ParamMap) => ReferralPageComponent.getProductReferral(parameterMap)));

  private readonly productReferral = toSignal(this.productReferralChanges, { requireSync: true });

  protected readonly referrals = REFERRALS;

  protected readonly cycleSteps = CYCLE_STEPS;

  protected readonly layout = signal(ReferralLayout.Side);

  private readonly scrollProgress = signal(ReferralPageComponent.getStepIndex(this.productReferral()));

  private readonly ringExcursionProgress = signal(NO_EXCURSION);

  protected readonly ringProgress = computed(() => this.scrollProgress() + this.ringExcursionProgress());

  protected readonly selectedReferral = computed(() => {
    const stepIndex = Math.round(this.scrollProgress());

    return validateReferral.assert(
      REFERRALS.at(
        this.layout() === ReferralLayout.Bottom
          ? ReferralPageComponent.getCyclicReferralIndex(stepIndex)
          : getClampedValue({ value: stepIndex, minimum: FIRST_REFERRAL_INDEX, maximum: LAST_REFERRAL_INDEX })
      )
    );
  });

  protected readonly selectedReferralCard = computed(() =>
    ReferralPageComponent.getReferralCard(this.selectedReferral())
  );

  private readonly requestedReferral = signal<Referral | null>(null);

  private readonly urlReferral = computed(() => this.requestedReferral() ?? this.selectedReferral());

  private readonly settledReferral = signal(this.productReferral());

  protected readonly photoReferralCards = computed(() =>
    [this.selectedReferralCard()].filter((referralCard: ReferralCard) => referralCard.photos.length > 0)
  );

  protected readonly settledReferralCard = computed(() =>
    ReferralPageComponent.getReferralCard(this.settledReferral())
  );

  private readonly isTurning = signal(false);

  private readonly isRendered = signal(false);

  private readonly isScrollSnapSuspended = signal(false);

  protected readonly isTrackSnapped = computed(
    () => this.layout() === ReferralLayout.Bottom && this.isRendered() && !this.isScrollSnapSuspended()
  );

  private readonly isLandingPending = signal(false);

  private readonly ringExcursionAnimation = signal<AnimationPlaybackControlsWithThen | null>(null);

  private readonly isSettling = signal(false);

  private readonly synchronizingReferral = signal<Referral | null>(null);

  private readonly scrollSettleDebouncer = new Debouncer(
    () => {
      this.settleScroll();
    },
    { wait: SCROLL_IDLE_DEBOUNCE_TIME_MILLISECONDS }
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    const abortController = new AbortController();
    this.pageEdgeGestureService.absorbGestureTail();
    this.pageEdgeGestureService.stopMomentumAtEdges();
    this.isLandingPending.set(
      this.pageEdgeGestureService.isAbsorbingGestureTail() && this.pageSlideService.isSliding()
    );
    destroyRef.onDestroy(() => {
      this.ringExcursionAnimation()?.stop();
      abortController.abort();
      this.scrollSettleDebouncer.cancel();
      this.removeScrollSnap();
      this.pageEdgeGestureService.resume();
      this.pageEdgeGestureService.releaseGestureTail();
      this.pageEdgeGestureService.releaseMomentumAtEdges();
    });

    this.pageEdgeGestureService.gestureStarts.pipe(takeUntilDestroyed()).subscribe(() => {
      this.isLandingPending.set(false);
    });

    this.pageEdgeGestureService.edgeStops
      .pipe(takeUntilDestroyed())
      .subscribe(({ direction, velocityPixelsPerMillisecond }: PageEdgeStop) => {
        this.spinRing(direction * velocityPixelsPerMillisecond);
      });

    effect(() => {
      if (!this.isLandingPending() || !this.isRendered() || this.pageSlideService.isSliding()) {
        return;
      }

      untracked(() => {
        this.isLandingPending.set(false);
        this.spinRing(this.pageSlideService.landingVelocityPixelsPerMillisecond());
      });
    });

    this.productReferralChanges.pipe(skip(1), takeUntilDestroyed()).subscribe((productReferral: Referral) => {
      if (productReferral === this.synchronizingReferral() || productReferral === this.urlReferral()) {
        return;
      }

      this.scrollToReferral(productReferral);
    });

    effect(() => {
      if (
        this.layout() !== ReferralLayout.Side ||
        !this.isRendered() ||
        this.isScrollSnapSuspended() ||
        this.pageEdgeGestureService.isAbsorbingGestureTail()
      ) {
        this.removeScrollSnap();
        return;
      }

      this.renderer.addClass(this.document.documentElement, DocumentElementClass.ScrollSnapAxis);
      this.renderer.addClass(this.document.documentElement, DocumentElementClass.ScrollSnapStrictness);
    });

    effect(() => {
      const urlReferral = this.urlReferral();
      if (
        urlReferral === this.productReferral() ||
        this.pageSlideService.isSliding() ||
        this.router.currentNavigation() !== null
      ) {
        return;
      }

      untracked(() => {
        this.synchronizingReferral.set(urlReferral);
        this.router
          .navigate([urlReferral], {
            relativeTo: this.activatedRoute,
            replaceUrl: true,
            queryParamsHandling: 'preserve',
            preserveFragment: true
          })
          .then(
            () => {
              this.synchronizingReferral.set(null);
            },
            (error: unknown) => {
              this.synchronizingReferral.set(null);
              this.errorHandler.handleError(error);
            }
          );
      });
    });

    afterNextRender(() => {
      const defaultView = getDefaultView(this.document);
      const trackElement = this.track().nativeElement;
      const listenerOptions: AddEventListenerOptions = {
        passive: true,
        signal: abortController.signal
      };
      defaultView.addEventListener(
        EventName.Scroll,
        () => {
          this.followScroll();
        },
        listenerOptions
      );
      trackElement.addEventListener(
        EventName.Scroll,
        () => {
          this.followScroll();
        },
        listenerOptions
      );
      defaultView.addEventListener(
        EventName.Resize,
        () => {
          const renderedLayout = this.getRenderedLayout();
          if (renderedLayout === this.layout()) {
            this.measureScrollProgress();
            return;
          }

          this.layout.set(renderedLayout);
          this.scrollToPosition({ position: this.getStepPosition(this.settledReferral()), behavior: 'instant' });
          this.measureScrollProgress();
        },
        listenerOptions
      );

      this.layout.set(this.getRenderedLayout());
      this.scrollToPosition({ position: this.getStepPosition(this.productReferral()), behavior: 'instant' });
      this.measureScrollProgress();
      this.isRendered.set(true);
    });
  }

  protected startTurn(): void {
    this.pageEdgeGestureService.suspend();
  }

  protected turn(progressDelta: number): void {
    if (!this.isTurning()) {
      this.isTurning.set(true);
      this.isScrollSnapSuspended.set(true);
      this.removeScrollSnap();
    }

    this.scrollToPosition({
      position: this.getScrollPosition() + progressDelta * this.getStepLength(),
      behavior: 'instant'
    });
  }

  protected endTurn(): void {
    if (this.isTurning()) {
      this.isTurning.set(false);
      this.scrollToReferral(this.selectedReferral());
      return;
    }

    if (this.isSettling()) {
      return;
    }

    this.pageEdgeGestureService.resume();
  }

  protected scrollToReferral(referral: Referral): void {
    const stepIndex = Math.round(this.scrollProgress());
    const targetPosition =
      this.layout() === ReferralLayout.Bottom
        ? (stepIndex +
            ((ReferralPageComponent.getStepIndex(referral) -
              ReferralPageComponent.getCyclicReferralIndex(stepIndex) +
              REFERRALS.length +
              HALF_REFERRAL_COUNT) %
              REFERRALS.length) -
            HALF_REFERRAL_COUNT) *
          this.getStepLength()
        : this.getStepPosition(referral);
    this.requestedReferral.set(referral);
    this.pageEdgeGestureService.suspend();
    this.isSettling.set(true);
    this.scrollToPosition({
      position: targetPosition,
      behavior: getReducedMotionMediaQueryList(this.document).matches ? 'instant' : 'smooth'
    });
    if (Math.abs(this.getScrollPosition() - targetPosition) > SCROLL_POSITION_TOLERANCE_PIXELS) {
      return;
    }

    this.settleScroll();
  }

  private spinRing(scrollVelocityPixelsPerMillisecond: number): void {
    if (
      this.layout() !== ReferralLayout.Side ||
      Math.abs(scrollVelocityPixelsPerMillisecond) < DECELERATION_MINIMUM_SPEED_PIXELS_PER_MILLISECOND ||
      getReducedMotionMediaQueryList(this.document).matches
    ) {
      return;
    }

    this.ringExcursionAnimation()?.stop();
    const { keyframes, ...transition } = ReferralPageComponent.getExcursion({
      from: this.ringExcursionProgress(),
      velocityPerMillisecond: scrollVelocityPixelsPerMillisecond / this.getStepLength(),
      maximumDepth: MAXIMUM_RING_EXCURSION_PROGRESS
    });
    this.ringExcursionAnimation.set(
      animate(this.ringExcursionProgress(), keyframes, {
        ...transition,
        onUpdate: (ringExcursionProgress: number) => {
          this.ringExcursionProgress.set(ringExcursionProgress);
        }
      })
    );
  }

  private settleScroll(): void {
    if (this.isTurning()) {
      return;
    }

    if (this.isSettling()) {
      this.isSettling.set(false);
      this.requestedReferral.set(null);
      this.isScrollSnapSuspended.set(false);
      this.pageEdgeGestureService.resume();
    }

    this.settledReferral.set(this.selectedReferral());
    if (this.layout() !== ReferralLayout.Bottom) {
      return;
    }

    const stepIndex = Math.round(this.scrollProgress());
    const centredStepIndex =
      MIDDLE_CYCLE_INDEX * REFERRALS.length + ReferralPageComponent.getCyclicReferralIndex(stepIndex);
    if (stepIndex === centredStepIndex) {
      return;
    }

    this.scrollToPosition({
      position: this.getScrollPosition() + (centredStepIndex - stepIndex) * this.getStepLength(),
      behavior: 'instant'
    });
    this.measureScrollProgress();
  }

  private followScroll(): void {
    this.measureScrollProgress();
    this.scrollSettleDebouncer.maybeExecute();
  }

  private measureScrollProgress(): void {
    this.scrollProgress.set(this.getScrollPosition() / this.getStepLength());
  }

  private getRenderedLayout(): ReferralLayout {
    return this.track().nativeElement.clientWidth > NO_TRACK_WIDTH ? ReferralLayout.Bottom : ReferralLayout.Side;
  }

  private getScrollPosition(): number {
    if (this.layout() === ReferralLayout.Bottom) {
      return this.track().nativeElement.scrollLeft;
    }

    return getDefaultView(this.document).scrollY;
  }

  private scrollToPosition({ position, behavior }: ScrollToPositionParameters): void {
    if (this.layout() === ReferralLayout.Bottom) {
      this.track().nativeElement.scrollTo({ left: position, behavior });
      return;
    }

    getDefaultView(this.document).scrollTo({ top: position, behavior });
  }

  private getStepPosition(referral: Referral): number {
    if (this.layout() === ReferralLayout.Bottom) {
      return (
        (MIDDLE_CYCLE_INDEX * REFERRALS.length + ReferralPageComponent.getStepIndex(referral)) * this.getStepLength()
      );
    }

    return Math.min(
      ReferralPageComponent.getStepIndex(referral) * this.getStepLength(),
      getScrollMeasurement(this.document).maximumScrollPosition
    );
  }

  private getStepLength(): number {
    if (this.layout() === ReferralLayout.Bottom) {
      return this.track().nativeElement.clientWidth;
    }

    const firstStep = this.steps().at(FIRST_REFERRAL_INDEX);
    if (firstStep === undefined) {
      throw new Error('Expected the referral page to render its scroll steps');
    }

    return firstStep.nativeElement.offsetHeight;
  }

  private removeScrollSnap(): void {
    this.renderer.removeClass(this.document.documentElement, DocumentElementClass.ScrollSnapAxis);
    this.renderer.removeClass(this.document.documentElement, DocumentElementClass.ScrollSnapStrictness);
  }

  private static getDeceleratedProgress(progress: number): number {
    return DECELERATION_INITIAL_SLOPE * progress - 2 * progress ** 3 + progress ** 4;
  }

  private static getExcursion({ from, velocityPerMillisecond, maximumDepth }: GetExcursionParameters): Excursion {
    const speed = Math.abs(velocityPerMillisecond);
    const naturalDepth = (speed * SOFT_DECELERATION_DURATION_MILLISECONDS) / DECELERATION_INITIAL_SLOPE;
    const depth = maximumDepth * (1 - Math.exp(-naturalDepth / maximumDepth));
    const outDurationMilliseconds = (DECELERATION_INITIAL_SLOPE * depth) / speed;
    const durationMilliseconds = outDurationMilliseconds + RECOVERY_DURATION_MILLISECONDS;
    return {
      keyframes: [from, from + Math.sign(velocityPerMillisecond) * depth, NO_EXCURSION],
      duration: millisecondsToSeconds(durationMilliseconds),
      times: [EXCURSION_START_TIME, outDurationMilliseconds / durationMilliseconds, EXCURSION_END_TIME],
      ease: [(progress: number) => ReferralPageComponent.getDeceleratedProgress(progress), easeInOut]
    };
  }

  private static getStepIndex(referral: Referral): number {
    const stepIndex = STEP_INDEX_BY_REFERRAL.get(referral);
    if (stepIndex === undefined) {
      throw new Error(`Expected the referral [${referral}] to have a scroll step`);
    }

    return stepIndex;
  }

  private static getCyclicReferralIndex(stepIndex: number): number {
    return ((stepIndex % REFERRALS.length) + REFERRALS.length) % REFERRALS.length;
  }

  private static getReferralCard(referral: Referral): ReferralCard {
    const referralCard = REFERRAL_CARD_BY_REFERRAL.get(referral);
    if (referralCard === undefined) {
      throw new Error(`Expected the referral [${referral}] to have a card`);
    }

    return referralCard;
  }

  private static getProductReferral(parameterMap: ParamMap): Referral {
    return validateReferral.assert(parameterMap.get(RouteParameter.Product));
  }
}
