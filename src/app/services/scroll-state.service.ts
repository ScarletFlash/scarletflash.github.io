import { DOCUMENT, DestroyRef, Service, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, EventType, Router, type Event, type Route } from '@angular/router';
import { type } from 'arktype';
import { distinctUntilChanged, filter, map, share } from 'rxjs';
import { PAGE_START_SCROLL_POSITION } from '../../declarations/constants/page-start-scroll-position';
import { BackgroundMotion } from '../../declarations/enums/background-motion.enum';
import { EventName } from '../../declarations/enums/event-name.enum';
import { PageDirection } from '../../declarations/enums/page-direction.enum';
import { PageEdge } from '../../declarations/enums/page-edge.enum';
import { RouteDataKey } from '../../declarations/enums/route-data-key.enum';
import { type ScrollMeasurement } from '../../declarations/interfaces/scroll-measurement.interface';
import { getClampedValue } from '../../utilities/get-clamped-value.utility';
import { getDefaultView } from '../../utilities/get-default-view.utility';
import { getPageNavigationInformation } from '../../utilities/get-page-navigation-information.utility';
import { getPageSlideDistance } from '../../utilities/get-page-slide-distance.utility';
import { getScrollMeasurement } from '../../utilities/get-scroll-measurement.utility';
import { getScrollingElement } from '../../utilities/get-scrolling-element.utility';
import { isAtPageEnd } from '../../utilities/is-at-page-end.utility';

const MINIMUM_PROGRESS = 0;
const MAXIMUM_PROGRESS = 1;
const FLOOR_TILT = 1;
const FULL_AUTO_MOVEMENT_SPEED_FACTOR = 1;
const NO_CONTENT_SCROLL_DISTANCE = 0;
const NO_PAGE_SLIDE_DISTANCE = 0;
const NO_LINE_REDUCTION = 0;
const FULL_LINE_REDUCTION = 1;

const validateBackgroundMotion = type.valueOf(BackgroundMotion);

@Service({ autoProvided: false })
export class ScrollStateService {
  private readonly activatedRoute = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly destroyRef = inject(DestroyRef);

  private readonly document = inject(DOCUMENT);

  private readonly writablePageRoute = signal(this.getPageRoute());

  public readonly pageRoute = this.writablePageRoute.asReadonly();

  public readonly pageRouteChanges = this.router.events.pipe(
    filter((event: Event) => event.type === EventType.NavigationEnd),
    map(() => this.getPageRoute()),
    distinctUntilChanged(),
    share()
  );

  private readonly measurement = signal<ScrollMeasurement | null>(null);

  private readonly backgroundMotion = signal(this.getPageBackgroundMotion());

  private readonly navigationDirection = signal<PageDirection | null>(null);

  private readonly landingContentScrollDistance = signal(NO_CONTENT_SCROLL_DISTANCE);

  public readonly landingEdge = computed(() => {
    const navigationDirection = this.navigationDirection();
    if (navigationDirection !== null) {
      return navigationDirection === PageDirection.Previous ? PageEdge.End : PageEdge.Start;
    }

    return this.backgroundMotion() === BackgroundMotion.Closing ? PageEdge.End : PageEdge.Start;
  });

  private readonly observedMeasurement = computed(() => {
    const measurement = this.measurement();
    if (measurement === null) {
      throw new Error('Expected ScrollStateService.observe to be called before the scroll state is read');
    }

    return measurement;
  });

  private readonly landingScrollPosition = computed(() =>
    this.landingEdge() === PageEdge.End ? this.observedMeasurement().maximumScrollPosition : PAGE_START_SCROLL_POSITION
  );

  private readonly pageScrollProgress = computed(() => {
    const measurement = this.observedMeasurement();
    if (isAtPageEnd(measurement)) {
      return MAXIMUM_PROGRESS;
    }

    return getClampedValue({
      value: measurement.scrollPosition / measurement.maximumScrollPosition,
      minimum: MINIMUM_PROGRESS,
      maximum: MAXIMUM_PROGRESS
    });
  });

  private readonly openingTiltProgress = computed(() =>
    this.backgroundMotion() === BackgroundMotion.Opening ? this.pageScrollProgress() : MAXIMUM_PROGRESS
  );

  private readonly closingTiltProgress = computed(() =>
    this.backgroundMotion() === BackgroundMotion.Closing ? this.pageScrollProgress() : MINIMUM_PROGRESS
  );

  public readonly tilt = computed(() => FLOOR_TILT - this.openingTiltProgress() - this.closingTiltProgress());

  public readonly autoMovementSpeedFactor = computed(
    () => FULL_AUTO_MOVEMENT_SPEED_FACTOR - this.openingTiltProgress()
  );

  public readonly lineReduction = computed(() =>
    this.backgroundMotion() === BackgroundMotion.Content ? FULL_LINE_REDUCTION : NO_LINE_REDUCTION
  );

  public readonly contentScrollDistanceAfterAlignment = computed(
    () =>
      this.landingContentScrollDistance() +
      (this.backgroundMotion() === BackgroundMotion.Content
        ? this.observedMeasurement().scrollPosition - this.landingScrollPosition()
        : NO_CONTENT_SCROLL_DISTANCE)
  );

  constructor() {
    this.pageRouteChanges.pipe(takeUntilDestroyed()).subscribe((pageRoute: Route) => {
      this.writablePageRoute.set(pageRoute);
      const navigationInformation = getPageNavigationInformation(this.router.currentNavigation()?.extras.info);
      const measurement = this.measurement();

      this.landingContentScrollDistance.set(
        (measurement === null ? NO_CONTENT_SCROLL_DISTANCE : this.contentScrollDistanceAfterAlignment()) +
          (navigationInformation === null
            ? NO_PAGE_SLIDE_DISTANCE
            : getPageSlideDistance({ direction: navigationInformation.direction, document: this.document }))
      );
      this.backgroundMotion.set(this.getPageBackgroundMotion());
      this.navigationDirection.set(navigationInformation?.direction ?? null);
      if (measurement === null) {
        return;
      }

      this.measurement.set({
        scrollPosition: this.landingScrollPosition(),
        maximumScrollPosition: measurement.maximumScrollPosition
      });
    });
  }

  public observe(): void {
    if (this.measurement() !== null) {
      throw new Error('Expected ScrollStateService to observe the page once');
    }

    this.measure();

    const defaultView = getDefaultView(this.document);
    const abortController = new AbortController();
    const listenerOptions: AddEventListenerOptions = {
      passive: true,
      signal: abortController.signal
    };
    defaultView.addEventListener(
      EventName.Scroll,
      () => {
        this.measure();
      },
      listenerOptions
    );
    defaultView.addEventListener(
      EventName.Resize,
      () => {
        this.measure();
      },
      listenerOptions
    );

    const resizeObserver = new ResizeObserver(() => {
      this.measure();
    });
    resizeObserver.observe(this.document.documentElement);

    this.destroyRef.onDestroy(() => {
      abortController.abort();
      resizeObserver.disconnect();
    });
  }

  public scrollToLandingEdge(): void {
    getDefaultView(this.document).scrollTo({
      top:
        this.landingEdge() === PageEdge.End
          ? getScrollingElement(this.document).scrollHeight
          : PAGE_START_SCROLL_POSITION,
      behavior: 'instant'
    });
  }

  public measure(): void {
    this.measurement.set(getScrollMeasurement(this.document));
  }

  private getPageRoute(): Route {
    const pageRoute = this.activatedRoute.snapshot.firstChild?.routeConfig;
    if (pageRoute === null || pageRoute === undefined) {
      throw new Error('Expected the home route to render one of its page routes');
    }

    return pageRoute;
  }

  private getPageBackgroundMotion(): BackgroundMotion {
    const backgroundMotion: unknown = this.activatedRoute.snapshot.firstChild?.data[RouteDataKey.BackgroundMotion];

    return validateBackgroundMotion.assert(backgroundMotion);
  }
}
