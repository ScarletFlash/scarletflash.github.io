import { DOCUMENT, DestroyRef, Service, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, EventType, Router, type Event, type Route } from '@angular/router';
import { Subject, distinctUntilChanged, filter, map } from 'rxjs';
import { PAGE_START_SCROLL_POSITION } from '../../declarations/constants/page-start-scroll-position';
import { EventName } from '../../declarations/enums/event-name.enum';
import { PageDirection } from '../../declarations/enums/page-direction.enum';
import { PageEdge } from '../../declarations/enums/page-edge.enum';
import { RouteDataKey } from '../../declarations/enums/route-data-key.enum';
import { type PageArrival } from '../../declarations/interfaces/page-arrival.interface';
import { type ScrollMeasurement } from '../../declarations/interfaces/scroll-measurement.interface';
import { validatePageEdge } from '../../declarations/validators/validate-page-edge.validator';
import { getClampedValue } from '../../utilities/get-clamped-value.utility';
import { getDefaultView } from '../../utilities/get-default-view.utility';
import { getPageNavigationInformation } from '../../utilities/get-page-navigation-information.utility';
import { getScrollMeasurement } from '../../utilities/get-scroll-measurement.utility';
import { getScrollingElement } from '../../utilities/get-scrolling-element.utility';
import { isAtPageEnd } from '../../utilities/is-at-page-end.utility';

const MINIMUM_PROGRESS = 0;
const MAXIMUM_PROGRESS = 1;
const NO_SCROLL_DISTANCE = 0;

@Service({ autoProvided: false })
export class ScrollStateService {
  private readonly activatedRoute = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly destroyRef = inject(DestroyRef);

  private readonly document = inject(DOCUMENT);

  private readonly writablePageRoute = signal(this.getPageRoute());

  public readonly pageRoute = this.writablePageRoute.asReadonly();

  private readonly pageArrivalEvents = new Subject<PageArrival>();

  public readonly pageArrivals = this.pageArrivalEvents.asObservable();

  private readonly measurement = signal<ScrollMeasurement | null>(null);

  private readonly navigationDirection = signal<PageDirection | null>(null);

  private readonly restingEdge = computed(() =>
    validatePageEdge.assert(this.pageRoute().data?.[RouteDataKey.RestingEdge])
  );

  public readonly landingEdge = computed(() => {
    const navigationDirection = this.navigationDirection();
    if (navigationDirection !== null) {
      return navigationDirection === PageDirection.Previous ? PageEdge.End : PageEdge.Start;
    }

    return this.restingEdge();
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

  public readonly pageScrollProgress = computed(() => {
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

  public readonly scrollDistanceFromLanding = computed(
    () => this.observedMeasurement().scrollPosition - this.landingScrollPosition()
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event: Event) => event.type === EventType.NavigationEnd),
        map(() => this.getPageRoute()),
        distinctUntilChanged(),
        takeUntilDestroyed()
      )
      .subscribe((pageRoute: Route) => {
        const measurement = this.measurement();
        const departureScrollDistance = measurement === null ? NO_SCROLL_DISTANCE : this.scrollDistanceFromLanding();
        const direction = getPageNavigationInformation(this.router.currentNavigation()?.extras.info)?.direction ?? null;

        this.writablePageRoute.set(pageRoute);
        this.navigationDirection.set(direction);
        if (measurement !== null) {
          this.measurement.set({
            scrollPosition: this.landingScrollPosition(),
            maximumScrollPosition: measurement.maximumScrollPosition
          });
        }

        this.pageArrivalEvents.next({ pageRoute, direction, departureScrollDistance });
      });
    this.destroyRef.onDestroy(() => {
      this.pageArrivalEvents.complete();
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
}
