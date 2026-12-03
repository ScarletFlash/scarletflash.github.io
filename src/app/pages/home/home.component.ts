import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  Injector,
  Renderer2,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterOutlet, type Route } from '@angular/router';
import { animationFrames, exhaustMap, filter, take } from 'rxjs';
import { DocumentElementClass } from '../../../declarations/enums/document-element-class.enum';
import { PageEdge } from '../../../declarations/enums/page-edge.enum';
import { type PageNavigationInformation } from '../../../declarations/interfaces/page-navigation-information.interface';
import { getDefaultView } from '../../../utilities/get-default-view.utility';
import { getNeighbourPageRoute } from '../../../utilities/get-neighbour-page-route.utility';
import { BackgroundComponent } from '../../components/background/background.component';
import { PageEdgeGestureService } from '../../services/page-edge-gesture.service';
import { PageSlideService } from '../../services/page-slide.service';
import { ScrollStateService } from '../../services/scroll-state.service';

const VISIBLE_VISIBILITY = 'visible';

const enum RevealPhase {
  Fallback,
  Hidden,
  Revealed
}

@Component({
  selector: 'app-home',
  imports: [RouterOutlet, BackgroundComponent],
  providers: [ScrollStateService, PageEdgeGestureService],
  templateUrl: './home.component.html',
  encapsulation: ViewEncapsulation.None
})
export class HomeComponent {
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  private readonly background = viewChild<BackgroundComponent, ElementRef<HTMLElement>>(BackgroundComponent, {
    read: ElementRef
  });

  private readonly activatedRoute = inject(ActivatedRoute);

  private readonly router = inject(Router);

  protected readonly scrollStateService = inject(ScrollStateService);

  private readonly pageEdgeGestureService = inject(PageEdgeGestureService);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly errorHandler = inject(ErrorHandler);

  private readonly injector = inject(Injector);

  private readonly destroyRef = inject(DestroyRef);

  private readonly document = inject(DOCUMENT);

  private readonly revealPhase = signal(
    this.scrollStateService.landingEdge() === PageEdge.Start ? RevealPhase.Revealed : RevealPhase.Fallback
  );

  protected readonly isContentHidden = computed(() => this.revealPhase() === RevealPhase.Hidden);

  protected readonly isRevealDelayed = computed(() => this.revealPhase() === RevealPhase.Fallback);

  private readonly isScrollStateSynchronized = signal(false);

  protected readonly isPageLeaving = signal(false);

  protected readonly slidingContentScrollDistance = computed(
    () => this.scrollStateService.contentScrollDistanceAfterAlignment() - this.pageSlideService.gridSlideOffset()
  );

  constructor() {
    const renderer = inject(Renderer2);
    const documentElement = this.document.documentElement;
    renderer.addClass(documentElement, DocumentElementClass.OverscrollContainment);
    this.destroyRef.onDestroy(() => {
      renderer.removeClass(documentElement, DocumentElementClass.OverscrollContainment);
    });

    this.scrollStateService.pageRouteChanges
      .pipe(
        filter(() => this.isScrollStateSynchronized()),
        takeUntilDestroyed()
      )
      .subscribe(() =>
        afterNextRender(
          () => {
            this.scrollStateService.scrollToLandingEdge();
          },
          {
            injector: this.injector
          }
        )
      );

    this.pageEdgeGestureService.pushes
      .pipe(
        filter(() => this.isScrollStateSynchronized() && !this.pageSlideService.isSliding()),
        exhaustMap(async (navigationInformation: PageNavigationInformation): Promise<void> => {
          const pageRoutes: readonly Route[] | undefined = this.activatedRoute.routeConfig?.children;
          if (pageRoutes === undefined) {
            throw new Error('Expected the home route to declare its page routes');
          }

          const neighbourPageRoute = getNeighbourPageRoute({
            pageRoutes,
            pageRoute: this.scrollStateService.pageRoute(),
            direction: navigationInformation.direction
          });
          if (neighbourPageRoute === undefined) {
            return;
          }

          if (neighbourPageRoute.path === undefined) {
            throw new Error('Expected every home page route to declare its path');
          }

          this.isPageLeaving.set(true);
          this.scrollStateService.measure();
          await this.waitForNextRender();
          await this.router
            .navigate([neighbourPageRoute.path], {
              relativeTo: this.activatedRoute,
              replaceUrl: true,
              queryParamsHandling: 'preserve',
              preserveFragment: true,
              info: navigationInformation
            })
            .catch((error: unknown) => {
              this.errorHandler.handleError(error);
            });
          this.isPageLeaving.set(false);
          await this.waitForNextRender();
        }),
        takeUntilDestroyed()
      )
      .subscribe();

    effect(() => {
      if (this.revealPhase() !== RevealPhase.Hidden) {
        return;
      }

      this.scrollStateService.scrollToLandingEdge();
    });

    effect(() => {
      this.pageSlideService.setBackgroundElement(this.background()?.nativeElement ?? null);
    });
    this.destroyRef.onDestroy(() => {
      this.pageSlideService.setPageContentElement(null);
      this.pageSlideService.setBackgroundElement(null);
    });

    afterNextRender(() => {
      this.scrollStateService.observe();
      this.pageEdgeGestureService.observe();
      this.pageSlideService.setPageContentElement(this.root().nativeElement);
      const defaultView = getDefaultView(this.document);
      defaultView.history.scrollRestoration = 'manual';

      if (defaultView.getComputedStyle(this.root().nativeElement).visibility === VISIBLE_VISIBILITY) {
        this.isScrollStateSynchronized.set(true);
        return;
      }

      this.revealPhase.set(RevealPhase.Hidden);
      animationFrames()
        .pipe(take(1), takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          this.revealPhase.set(RevealPhase.Revealed);
          this.isScrollStateSynchronized.set(true);
        });
    });
  }

  private waitForNextRender(): Promise<void> {
    return new Promise<void>((resolve: () => void) => afterNextRender(resolve, { injector: this.injector }));
  }
}
