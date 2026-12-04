import { DOCUMENT, Service, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type Route } from '@angular/router';
import { BackgroundFill } from '../../declarations/enums/background-fill.enum';
import { BackgroundGrid } from '../../declarations/enums/background-grid.enum';
import { BackgroundMotion } from '../../declarations/enums/background-motion.enum';
import { RouteDataKey } from '../../declarations/enums/route-data-key.enum';
import { type BackgroundState } from '../../declarations/interfaces/background-state.interface';
import { type PageArrival } from '../../declarations/interfaces/page-arrival.interface';
import { type PageBackground } from '../../declarations/interfaces/page-background.interface';
import { validatePageBackground } from '../../declarations/validators/validate-page-background.validator';
import { getPageSlideDistance } from '../../utilities/get-page-slide-distance.utility';
import { PageSlideService } from './page-slide.service';
import { ScrollStateService } from './scroll-state.service';

const MINIMUM_PROGRESS = 0;
const MAXIMUM_PROGRESS = 1;
const FLOOR_TILT = 1;
const FULL_AUTO_MOVEMENT_SPEED_FACTOR = 1;
const NO_CONTENT_SCROLL_DISTANCE = 0;
const NO_PAGE_SLIDE_DISTANCE = 0;
const NO_LINE_REDUCTION = 0;
const FULL_LINE_REDUCTION = 1;
const LINE_REDUCTION_BY_GRID: Readonly<Record<BackgroundGrid, number>> = {
  [BackgroundGrid.Lines]: NO_LINE_REDUCTION,
  [BackgroundGrid.Crossings]: FULL_LINE_REDUCTION
};
const FULL_FILL_BRIGHTNESS = 1;
const DIMMED_FILL_BRIGHTNESS = 0.5;
const FILL_BRIGHTNESS_BY_FILL: Readonly<Record<BackgroundFill, number>> = {
  [BackgroundFill.Full]: FULL_FILL_BRIGHTNESS,
  [BackgroundFill.Dimmed]: DIMMED_FILL_BRIGHTNESS
};

@Service({ autoProvided: false })
export class BackgroundStateService {
  private readonly scrollStateService = inject(ScrollStateService);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly document = inject(DOCUMENT);

  private readonly pageBackground = signal(
    BackgroundStateService.getPageBackground(this.scrollStateService.pageRoute())
  );

  private readonly landingContentScrollDistance = signal(NO_CONTENT_SCROLL_DISTANCE);

  private readonly openingTiltProgress = computed(() =>
    this.pageBackground().motion === BackgroundMotion.Opening
      ? this.scrollStateService.pageScrollProgress()
      : MAXIMUM_PROGRESS
  );

  private readonly closingTiltProgress = computed(() =>
    this.pageBackground().motion === BackgroundMotion.Closing
      ? this.scrollStateService.pageScrollProgress()
      : MINIMUM_PROGRESS
  );

  private readonly contentScrollDistance = computed(
    () =>
      this.landingContentScrollDistance() +
      (this.pageBackground().motion === BackgroundMotion.Content
        ? this.scrollStateService.scrollDistanceFromLanding()
        : NO_CONTENT_SCROLL_DISTANCE)
  );

  public readonly state = computed((): BackgroundState => ({
    tilt: FLOOR_TILT - this.openingTiltProgress() - this.closingTiltProgress(),
    autoMovementSpeedFactor: FULL_AUTO_MOVEMENT_SPEED_FACTOR - this.openingTiltProgress(),
    contentScrollDistance: this.contentScrollDistance() - this.pageSlideService.remainingSlideDistance(),
    lineReduction: LINE_REDUCTION_BY_GRID[this.pageBackground().grid],
    fillBrightness: FILL_BRIGHTNESS_BY_FILL[this.pageBackground().fill]
  }));

  constructor() {
    this.scrollStateService.pageArrivals
      .pipe(takeUntilDestroyed())
      .subscribe(({ pageRoute, direction, departureScrollDistance }: PageArrival) => {
        this.landingContentScrollDistance.set(
          this.landingContentScrollDistance() +
            (this.pageBackground().motion === BackgroundMotion.Content
              ? departureScrollDistance
              : NO_CONTENT_SCROLL_DISTANCE) +
            (direction === null ? NO_PAGE_SLIDE_DISTANCE : getPageSlideDistance({ direction, document: this.document }))
        );
        this.pageBackground.set(BackgroundStateService.getPageBackground(pageRoute));
      });
  }

  private static getPageBackground(pageRoute: Route): PageBackground {
    return validatePageBackground.assert(pageRoute.data?.[RouteDataKey.Background]);
  }
}
