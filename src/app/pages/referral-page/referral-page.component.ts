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
  viewChildren,
  type ElementRef
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, type ParamMap } from '@angular/router';
import { Debouncer } from '@tanstack/pacer';
import { type } from 'arktype';
import { map, skip } from 'rxjs';
import { FIRST_REFERRAL_INDEX } from '../../../declarations/constants/first-referral-index';
import { LAST_REFERRAL_INDEX } from '../../../declarations/constants/last-referral-index';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../declarations/constants/referral-card-by-referral';
import { REFERRALS } from '../../../declarations/constants/referrals';
import { DocumentElementClass } from '../../../declarations/enums/document-element-class.enum';
import { EventName } from '../../../declarations/enums/event-name.enum';
import { type Referral } from '../../../declarations/enums/referral.enum';
import { RouteParameter } from '../../../declarations/enums/route-parameter.enum';
import { type ReferralCard } from '../../../declarations/interfaces/referral-card.interface';
import { validateReferral } from '../../../declarations/validators/validate-referral.validator';
import { getClampedValue } from '../../../utilities/get-clamped-value.utility';
import { getReducedMotionMediaQueryList } from '../../../utilities/get-reduced-motion-media-query-list.utility';
import { getScrollMeasurement } from '../../../utilities/get-scroll-measurement.utility';
import { PageEdgeGestureService } from '../../services/page-edge-gesture.service';
import { PageSlideService } from '../../services/page-slide.service';
import { ReferralInformationComponent } from './components/referral-information/referral-information.component';
import { ReferralRingComponent } from './components/referral-ring/referral-ring.component';

const SCROLL_IDLE_DEBOUNCE_TIME_MILLISECONDS = 150;
const SCROLL_POSITION_TOLERANCE_PIXELS = 1;
const STEP_INDEX_BY_REFERRAL: ReadonlyMap<Referral, number> = new Map<Referral, number>(
  REFERRALS.map((referral: Referral, index: number) => [referral, index])
);

const validateActivatedRoute = type.instanceOf(ActivatedRoute);

const getStepIndex = (referral: Referral): number => {
  const stepIndex = STEP_INDEX_BY_REFERRAL.get(referral);
  if (stepIndex === undefined) {
    throw new Error(`Expected the referral [${referral}] to have a scroll step`);
  }

  return stepIndex;
};

const getReferralCard = (referral: Referral): ReferralCard => {
  const referralCard = REFERRAL_CARD_BY_REFERRAL.get(referral);
  if (referralCard === undefined) {
    throw new Error(`Expected the referral [${referral}] to have a card`);
  }

  return referralCard;
};

const getProductReferral = (parameterMap: ParamMap): Referral =>
  validateReferral.assert(parameterMap.get(RouteParameter.Product));

@Component({
  selector: 'app-referral-page',
  imports: [ReferralRingComponent, ReferralInformationComponent],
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

  private readonly productReferralChanges = validateActivatedRoute
    .assert(this.activatedRoute.firstChild)
    .paramMap.pipe(map(getProductReferral));

  private readonly productReferral = toSignal(this.productReferralChanges, { requireSync: true });

  protected readonly referrals = REFERRALS;

  protected readonly scrollProgress = signal(getStepIndex(this.productReferral()));

  protected readonly selectedReferral = computed(() =>
    validateReferral.assert(
      REFERRALS.at(
        getClampedValue({
          value: Math.round(this.scrollProgress()),
          minimum: FIRST_REFERRAL_INDEX,
          maximum: LAST_REFERRAL_INDEX
        })
      )
    )
  );

  protected readonly selectedReferralCard = computed(() => getReferralCard(this.selectedReferral()));

  private readonly requestedReferral = signal<Referral | null>(null);

  private readonly urlReferral = computed(() => this.requestedReferral() ?? this.selectedReferral());

  private readonly settledReferral = signal(this.productReferral());

  protected readonly settledReferralCard = computed(() => getReferralCard(this.settledReferral()));

  private readonly isTurning = signal(false);

  private readonly isRendered = signal(false);

  private readonly isScrollSnapSuspended = signal(false);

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
    destroyRef.onDestroy(() => {
      abortController.abort();
      this.scrollSettleDebouncer.cancel();
      this.removeScrollSnap();
      this.pageEdgeGestureService.resume();
      this.pageEdgeGestureService.releaseGestureTail();
    });

    this.productReferralChanges.pipe(skip(1), takeUntilDestroyed()).subscribe((productReferral: Referral) => {
      if (productReferral === this.synchronizingReferral() || productReferral === this.urlReferral()) {
        return;
      }

      this.scrollToReferral(productReferral);
    });

    effect(() => {
      if (!this.isRendered() || this.isScrollSnapSuspended() || this.pageEdgeGestureService.isAbsorbingGestureTail()) {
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
      const listenerOptions: AddEventListenerOptions = {
        passive: true,
        signal: abortController.signal
      };
      window.addEventListener(
        EventName.Scroll,
        () => {
          this.measureScrollProgress();
          this.scrollSettleDebouncer.maybeExecute();
        },
        listenerOptions
      );
      window.addEventListener(
        EventName.Resize,
        () => {
          this.measureScrollProgress();
        },
        listenerOptions
      );

      window.scrollTo({
        top: getStepIndex(this.productReferral()) * this.getStepHeight(),
        behavior: 'instant'
      });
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

    window.scrollTo({ top: window.scrollY + progressDelta * this.getStepHeight(), behavior: 'instant' });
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
    const top = Math.min(getStepIndex(referral) * this.getStepHeight(), getScrollMeasurement().maximumScrollPosition);
    this.requestedReferral.set(referral);
    this.pageEdgeGestureService.suspend();
    this.isSettling.set(true);
    window.scrollTo({ top, behavior: getReducedMotionMediaQueryList().matches ? 'instant' : 'smooth' });
    if (Math.abs(window.scrollY - top) > SCROLL_POSITION_TOLERANCE_PIXELS) {
      return;
    }

    this.settleScroll();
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
  }

  private measureScrollProgress(): void {
    this.scrollProgress.set(window.scrollY / this.getStepHeight());
  }

  private getStepHeight(): number {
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
}
