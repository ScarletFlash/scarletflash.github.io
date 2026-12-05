import { DOCUMENT, RendererFactory2, RendererStyleFlags2, Service, computed, inject, signal } from '@angular/core';
import { Router, type ViewTransitionInfo } from '@angular/router';
import { Debouncer } from '@tanstack/pacer';
import {
  animate,
  millisecondsToSeconds,
  motionValue,
  secondsToMilliseconds,
  type AnimationPlaybackControls,
  type BezierDefinition,
  type MotionValue
} from 'motion';
import { CSS_VALUE_SEPARATOR } from '../../declarations/constants/css-value-separator';
import { EASE_OUT_CUBIC } from '../../declarations/constants/ease-out-cubic';
import { NO_VELOCITY } from '../../declarations/constants/no-velocity';
import { ZERO_LENGTH } from '../../declarations/constants/zero-length';
import { DocumentElementClass } from '../../declarations/enums/document-element-class.enum';
import { EventName } from '../../declarations/enums/event-name.enum';
import { Opacity } from '../../declarations/enums/opacity.enum';
import { type PageSlideExitParticipant } from '../../declarations/interfaces/page-slide-exit-participant.interface';
import { type PageSlideItemPreparation } from '../../declarations/interfaces/page-slide-item-preparation.interface';
import { getClampedValue } from '../../utilities/get-clamped-value.utility';
import { getDefaultView } from '../../utilities/get-default-view.utility';
import { getPageNavigationInformation } from '../../utilities/get-page-navigation-information.utility';
import { getPageSlideDistance } from '../../utilities/get-page-slide-distance.utility';
import { getPixelLength } from '../../utilities/get-pixel-length.utility';
import { getReducedMotionMediaQueryList } from '../../utilities/get-reduced-motion-media-query-list.utility';

const enum ViewTransitionPseudoElement {
  Group = 'view-transition-group',
  Old = 'view-transition-old',
  New = 'view-transition-new'
}

interface GetViewTransitionPseudoElementParameters {
  readonly pseudoElement: ViewTransitionPseudoElement;
  readonly name: string;
}

const DEFAULT_SLIDE_DURATION_MILLISECONDS = 450;
const MINIMUM_SLIDE_DURATION_MILLISECONDS = 250;
const MAXIMUM_SLIDE_DURATION_MILLISECONDS = 600;
const [SLIDE_EASING_FIRST_CONTROL_POINT_X, SLIDE_EASING_FIRST_CONTROL_POINT_Y]: BezierDefinition = EASE_OUT_CUBIC;
const SLIDE_EASING_INITIAL_SLOPE = SLIDE_EASING_FIRST_CONTROL_POINT_Y / SLIDE_EASING_FIRST_CONTROL_POINT_X;
const DRIVEN_TIMELINE_DURATION_MILLISECONDS = 1000;
const LINEAR_EASING_CURVE = 'linear';
const GESTURE_SPRING_DURATION_SECONDS = 0.12;
const NO_SPRING_ELASTICITY = 0;
const RELEASE_IDLE_MILLISECONDS = 120;
const NO_PROGRESS = 0;
const FULL_PROGRESS = 1;
const NO_REMAINING_SLIDE_DISTANCE = 0;
const NO_SLIDE_SHIFT = 0;
const NONE_KEYWORD = 'none';
const RUNNING_PLAY_STATE: AnimationPlayState = 'running';
const PAGE_CONTENT_VIEW_TRANSITION_NAME = 'home-page';
const BACKGROUND_VIEW_TRANSITION_NAME = 'page-slide-background';
const ROOT_VIEW_TRANSITION_NAME = 'root';
const BACKGROUND_LAYER_ORDER = -1;
const LEAVING_LAYER_ORDER = 1;
const HOLDING_FILL_MODE: FillMode = 'both';
const NO_TRANSLATE_AXES: readonly string[] = [ZERO_LENGTH, ZERO_LENGTH, ZERO_LENGTH];
const TRANSLATE_AXIS_PATTERN = /(?:[^\s()]+|\((?:[^()]|\([^()]*\))*\))+/g;
const VIEW_TRANSITION_NAME_PROPERTY = 'view-transition-name';
const EXIT_VIEW_TRANSITION_NAME_PREFIX = 'page-slide-exit-';
const ENTRANCE_VIEW_TRANSITION_NAME_PREFIX = 'page-slide-entrance-';
const LAYER_VIEW_TRANSITION_NAME_PREFIX = 'page-slide-layer-';
const VIEW_TRANSITION_PSEUDO_ELEMENT_PREFIX = '::view-transition';

interface NamedElement {
  readonly element: Element;
  readonly name: string;
}

interface NamedLayer extends NamedElement {
  readonly backdropFilter: string;
  readonly borderRadius: string;
}

interface NameElementParameters {
  readonly element: Element;
  readonly namePrefix: string;
}

interface GetLayerAnimationsParameters {
  readonly layer: NamedLayer;
  readonly imagePseudoElement: ViewTransitionPseudoElement;
  readonly fromShift: number;
  readonly toShift: number;
  readonly options: KeyframeAnimationOptions;
}

interface GetItemGroupsParameters {
  readonly namedItems: NamedItems;
  readonly layers: readonly NamedLayer[];
}

interface GetItemAnimationsParameters {
  readonly names: readonly string[];
  readonly imagePseudoElement: ViewTransitionPseudoElement;
  readonly fromShift: number;
  readonly toShift: number;
  readonly options: KeyframeAnimationOptions;
}

interface CapturedAnimation {
  readonly animation: Animation;
  readonly effect: KeyframeEffect;
  readonly targetStyle: CSSStyleDeclaration;
  readonly currentTime: number;
}

interface NamedItems {
  readonly preparation: PageSlideItemPreparation;
  readonly names: readonly string[];
}

interface ItemPlayback {
  readonly preparation: PageSlideItemPreparation;
  readonly itemGroups: readonly (readonly string[])[];
}

interface ContinuedAnimation {
  readonly group: string;
  readonly oldImage: string;
  readonly keyframes: Keyframe[];
  readonly timing: EffectTiming;
  readonly currentTime: number;
}

interface DrivenSlide {
  readonly transition: ViewTransition;
  readonly slideDistance: number;
  readonly progress: MotionValue<number>;
  readonly initialVelocityPixelsPerMillisecond: number;
}

interface SlideAnimations {
  readonly drivenAnimations: readonly Animation[];
  readonly continuedAnimations: readonly Animation[];
  readonly itemAnimations: readonly AnimationPlaybackControls[];
}

@Service()
export class PageSlideService {
  private readonly router = inject(Router);

  private readonly document = inject(DOCUMENT);

  private readonly runningTransition = signal<ViewTransition | null>(null);

  public readonly isSliding = computed(() => this.runningTransition() !== null);

  private readonly writableRemainingSlideDistance = signal(NO_REMAINING_SLIDE_DISTANCE);

  public readonly remainingSlideDistance = this.writableRemainingSlideDistance.asReadonly();

  private readonly writableLandingVelocityPixelsPerMillisecond = signal(NO_VELOCITY);

  public readonly landingVelocityPixelsPerMillisecond = this.writableLandingVelocityPixelsPerMillisecond.asReadonly();

  private readonly renderer = inject(RendererFactory2).createRenderer(null, null);

  private readonly exitParticipants = new Set<PageSlideExitParticipant>();

  private readonly drivenSlide = signal<DrivenSlide | null>(null);

  private readonly slideAnimations = signal<SlideAnimations | null>(null);

  private readonly targetProgress = signal(NO_PROGRESS);

  private readonly progressAnimation = signal<AnimationPlaybackControls | null>(null);

  private readonly isSlideReleased = signal(false);

  private readonly isSlideCompleted = signal(false);

  private readonly isSlideFinishing = signal(false);

  private readonly releaseIdleDebouncer = new Debouncer(
    () => {
      this.release();
    },
    { wait: RELEASE_IDLE_MILLISECONDS }
  );

  private readonly pageContentElement = signal<Element | null>(null);

  private readonly backgroundElement = signal<Element | null>(null);

  private readonly layers = new Set<Element>();

  private readonly enteringLayers = signal<readonly NamedElement[]>([]);

  private readonly entrances = signal<readonly NamedItems[]>([]);

  private viewTransitionNameCount = 0;

  private static readonly PAGE_CONTENT_GROUP = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.Group,
    name: PAGE_CONTENT_VIEW_TRANSITION_NAME
  });

  private static readonly OLD_PAGE_CONTENT_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.Old,
    name: PAGE_CONTENT_VIEW_TRANSITION_NAME
  });

  private static readonly NEW_PAGE_CONTENT_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.New,
    name: PAGE_CONTENT_VIEW_TRANSITION_NAME
  });

  private static readonly OLD_ROOT_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.Old,
    name: ROOT_VIEW_TRANSITION_NAME
  });

  private static readonly NEW_ROOT_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.New,
    name: ROOT_VIEW_TRANSITION_NAME
  });

  private static readonly BACKGROUND_GROUP = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.Group,
    name: BACKGROUND_VIEW_TRANSITION_NAME
  });

  private static readonly OLD_BACKGROUND_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.Old,
    name: BACKGROUND_VIEW_TRANSITION_NAME
  });

  private static readonly NEW_BACKGROUND_IMAGE = PageSlideService.getViewTransitionPseudoElement({
    pseudoElement: ViewTransitionPseudoElement.New,
    name: BACKGROUND_VIEW_TRANSITION_NAME
  });

  public addExitParticipant(participant: PageSlideExitParticipant): void {
    this.exitParticipants.add(participant);
  }

  public removeExitParticipant(participant: PageSlideExitParticipant): void {
    this.exitParticipants.delete(participant);
  }

  public addLayer(element: Element): void {
    this.layers.add(element);
    if (this.runningTransition() === null) {
      return;
    }

    this.enteringLayers.update((enteringLayers: readonly NamedElement[]) =>
      enteringLayers.concat({
        element,
        name: this.nameElement({ element, namePrefix: LAYER_VIEW_TRANSITION_NAME_PREFIX })
      })
    );
  }

  public removeLayer(element: Element): void {
    this.layers.delete(element);
  }

  public addEntrance(preparation: PageSlideItemPreparation): void {
    if (this.runningTransition() === null || this.slideAnimations() !== null) {
      return;
    }

    this.entrances.update((entrances: readonly NamedItems[]) =>
      entrances.concat({
        preparation,
        names: preparation.elements.map((element: Element) =>
          this.nameElement({ element, namePrefix: ENTRANCE_VIEW_TRANSITION_NAME_PREFIX })
        )
      })
    );
  }

  public setPageContentElement(element: Element | null): void {
    this.pageContentElement.set(element);
  }

  public setBackgroundElement(element: Element | null): void {
    this.backgroundElement.set(element);
  }

  public drive(deltaPixels: number): void {
    const drivenSlide = this.drivenSlide();
    if (drivenSlide === null || this.isSlideFinishing()) {
      return;
    }

    const progressDelta = deltaPixels / drivenSlide.slideDistance;
    if (progressDelta <= NO_PROGRESS) {
      return;
    }

    const baseProgress = this.isSlideReleased() ? drivenSlide.progress.get() : this.targetProgress();
    const targetProgress = Math.min(baseProgress + progressDelta, FULL_PROGRESS);
    this.isSlideReleased.set(false);
    this.targetProgress.set(targetProgress);
    this.releaseIdleDebouncer.maybeExecute();

    if (targetProgress === FULL_PROGRESS) {
      this.isSlideFinishing.set(true);
      this.releaseIdleDebouncer.cancel();
      const slideLength = Math.abs(drivenSlide.slideDistance);
      const remainingDistance = (FULL_PROGRESS - drivenSlide.progress.get()) * slideLength;
      const velocityPixelsPerMillisecond = this.getProgressVelocityPixelsPerMillisecond(drivenSlide);
      const durationMilliseconds =
        velocityPixelsPerMillisecond > NO_VELOCITY
          ? Math.min(remainingDistance / velocityPixelsPerMillisecond, MAXIMUM_SLIDE_DURATION_MILLISECONDS)
          : DEFAULT_SLIDE_DURATION_MILLISECONDS;
      this.writableLandingVelocityPixelsPerMillisecond.set(
        (Math.sign(drivenSlide.slideDistance) * remainingDistance) / durationMilliseconds
      );

      this.progressAnimation()?.stop();
      this.progressAnimation.set(
        animate(drivenSlide.progress, FULL_PROGRESS, {
          duration: millisecondsToSeconds(durationMilliseconds),
          ease: LINEAR_EASING_CURVE,
          onComplete: () => {
            this.completeSlide();
          }
        })
      );
      return;
    }

    this.progressAnimation()?.stop();
    this.progressAnimation.set(
      animate(drivenSlide.progress, targetProgress, {
        type: 'spring',
        visualDuration: GESTURE_SPRING_DURATION_SECONDS,
        bounce: NO_SPRING_ELASTICITY,
        velocity: secondsToMilliseconds(
          this.getProgressVelocityPixelsPerMillisecond(drivenSlide) / Math.abs(drivenSlide.slideDistance)
        )
      })
    );
  }

  public release(): void {
    if (this.drivenSlide() === null || this.isSlideReleased() || this.isSlideFinishing()) {
      return;
    }

    this.releaseIdleDebouncer.cancel();
    this.isSlideReleased.set(true);
    if (this.slideAnimations() === null) {
      return;
    }

    this.settleReleasedSlide();
  }

  public slide({ transition }: ViewTransitionInfo): void {
    const navigationInformation = getPageNavigationInformation(this.router.currentNavigation()?.extras.info);
    if (navigationInformation === null || getReducedMotionMediaQueryList(this.document).matches) {
      transition.skipTransition();
      return;
    }

    const pageContentElement = this.pageContentElement();
    if (pageContentElement === null) {
      throw new Error('Expected the home page to set its page content element before a page slide');
    }

    this.renderer.setStyle(
      pageContentElement,
      VIEW_TRANSITION_NAME_PROPERTY,
      PAGE_CONTENT_VIEW_TRANSITION_NAME,
      RendererStyleFlags2.DashCase
    );
    const backgroundElement = this.backgroundElement();
    const rootImageOpacity = backgroundElement === null ? Opacity.Visible : Opacity.Hidden;
    if (backgroundElement !== null) {
      this.renderer.setStyle(
        backgroundElement,
        VIEW_TRANSITION_NAME_PROPERTY,
        BACKGROUND_VIEW_TRANSITION_NAME,
        RendererStyleFlags2.DashCase
      );
    }

    const defaultView = getDefaultView(this.document);
    const captureTimeStamp = performance.now();
    const capturedScrollPosition = defaultView.scrollY;
    const capturedAnimations: readonly CapturedAnimation[] = this.document
      .getAnimations()
      .flatMap((animation: Animation): readonly CapturedAnimation[] => {
        const effect = animation.effect;
        if (
          !(effect instanceof KeyframeEffect) ||
          effect.target === null ||
          effect.pseudoElement !== null ||
          animation.playState !== RUNNING_PLAY_STATE ||
          typeof animation.currentTime !== 'number'
        ) {
          return [];
        }

        const targetStyle = defaultView.getComputedStyle(effect.target);
        if (targetStyle.viewTransitionName === NONE_KEYWORD) {
          return [];
        }

        return [{ animation, effect, targetStyle, currentTime: animation.currentTime }];
      });
    capturedAnimations.forEach(({ animation }: CapturedAnimation) => {
      animation.pause();
    });
    const continuedAnimations: readonly ContinuedAnimation[] = capturedAnimations.map(
      ({ effect, targetStyle, currentTime }: CapturedAnimation): ContinuedAnimation => {
        const capturedTranslateAxes = PageSlideService.getTranslateAxes(targetStyle.translate);

        return {
          group: PageSlideService.getViewTransitionPseudoElement({
            pseudoElement: ViewTransitionPseudoElement.Group,
            name: targetStyle.viewTransitionName
          }),
          oldImage: PageSlideService.getViewTransitionPseudoElement({
            pseudoElement: ViewTransitionPseudoElement.Old,
            name: targetStyle.viewTransitionName
          }),
          keyframes: effect.getKeyframes().map((keyframe: ComputedKeyframe): Keyframe => {
            if (typeof keyframe['translate'] !== 'string') {
              return keyframe;
            }

            return {
              ...keyframe,
              translate: PageSlideService.getTranslateAxes(keyframe['translate'])
                .map((axis: string, index: number) => `calc(${axis} - ${capturedTranslateAxes[index]})`)
                .join(CSS_VALUE_SEPARATOR)
            };
          }),
          timing: effect.getTiming(),
          currentTime
        };
      }
    );
    const namedExits: readonly NamedItems[] = Array.from(
      this.exitParticipants,
      (participant: PageSlideExitParticipant): NamedItems => {
        const preparation = participant.prepareExit();

        return {
          preparation,
          names: preparation.elements.map((element: Element) =>
            this.nameElement({ element, namePrefix: EXIT_VIEW_TRANSITION_NAME_PREFIX })
          )
        };
      }
    );
    const leavingLayers = Array.from(this.layers, (element: Element): NamedLayer =>
      PageSlideService.getNamedLayer({
        element,
        name: this.nameElement({ element, namePrefix: LAYER_VIEW_TRANSITION_NAME_PREFIX })
      })
    );
    const exitPlaybacks = namedExits.map((namedItems: NamedItems): ItemPlayback => ({
      preparation: namedItems.preparation,
      itemGroups: PageSlideService.getItemGroups({ namedItems, layers: leavingLayers })
    }));
    const leavingElements = namedExits
      .flatMap((namedExit: NamedItems) => namedExit.preparation.elements)
      .concat(leavingLayers.map((layer: NamedLayer) => layer.element));
    this.enteringLayers.set([]);
    this.entrances.set([]);
    transition.updateCallbackDone.then(
      () => {
        this.unnameElements(leavingElements);
      },
      () => {
        this.unnameElements(leavingElements);
      }
    );

    const slideDistance = getPageSlideDistance({ direction: navigationInformation.direction, document: this.document });
    const drivenSlide: DrivenSlide = {
      transition,
      slideDistance,
      progress: motionValue(NO_PROGRESS),
      initialVelocityPixelsPerMillisecond: navigationInformation.velocityPixelsPerMillisecond ?? NO_VELOCITY
    };
    this.progressAnimation()?.stop();
    this.releaseIdleDebouncer.cancel();
    this.drivenSlide.set(drivenSlide);
    this.writableLandingVelocityPixelsPerMillisecond.set(NO_VELOCITY);
    this.slideAnimations.set(null);
    this.targetProgress.set(NO_PROGRESS);
    this.progressAnimation.set(null);
    this.isSlideCompleted.set(false);
    this.isSlideFinishing.set(false);
    this.runningTransition.set(transition);
    this.renderer.addClass(this.document.documentElement, DocumentElementClass.ScrollLock);
    this.writableRemainingSlideDistance.set(slideDistance);
    drivenSlide.progress.on(EventName.Change, (progress: number) => {
      if (this.drivenSlide() !== drivenSlide) {
        return;
      }

      this.applyProgress(progress);
    });
    this.isSlideReleased.set(!navigationInformation.isGestureDriven);
    if (navigationInformation.isGestureDriven) {
      this.releaseIdleDebouncer.maybeExecute();
    }

    transition.finished.then(
      () => {
        this.finishDrivenSlide(drivenSlide);
      },
      () => {
        this.finishDrivenSlide(drivenSlide);
      }
    );
    transition.ready.then(
      () => {
        if (this.drivenSlide() !== drivenSlide) {
          return;
        }

        const documentElement = this.document.documentElement;
        const entrances = this.entrances();
        const enteringLayers = this.enteringLayers().map((namedElement: NamedElement) =>
          PageSlideService.getNamedLayer(namedElement)
        );
        const scrollShiftSinceCapture = defaultView.scrollY - capturedScrollPosition;
        const drivenAnimationOptions: KeyframeAnimationOptions = {
          duration: DRIVEN_TIMELINE_DURATION_MILLISECONDS,
          easing: LINEAR_EASING_CURVE,
          fill: HOLDING_FILL_MODE
        };

        this.document
          .getAnimations()
          .filter(
            (animation: Animation) =>
              animation.effect instanceof KeyframeEffect &&
              animation.effect.pseudoElement === PageSlideService.PAGE_CONTENT_GROUP
          )
          .forEach((animation: Animation) => {
            animation.cancel();
          });

        const drivenAnimations: readonly Animation[] = [
          documentElement.animate(
            {
              transform: [
                PageSlideService.getTranslateYTransform(scrollShiftSinceCapture),
                PageSlideService.getTranslateYTransform(scrollShiftSinceCapture - slideDistance)
              ],
              opacity: [Opacity.Visible, Opacity.Visible]
            },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.OLD_PAGE_CONTENT_IMAGE }
          ),
          documentElement.animate(
            {
              transform: [
                PageSlideService.getTranslateYTransform(slideDistance),
                PageSlideService.getTranslateYTransform(NO_SLIDE_SHIFT)
              ],
              opacity: [Opacity.Visible, Opacity.Visible]
            },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.NEW_PAGE_CONTENT_IMAGE }
          ),
          documentElement.animate(
            { opacity: [Opacity.Hidden, Opacity.Hidden] },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.OLD_ROOT_IMAGE }
          ),
          documentElement.animate(
            { opacity: [rootImageOpacity, rootImageOpacity] },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.NEW_ROOT_IMAGE }
          ),
          documentElement.animate(
            { zIndex: [BACKGROUND_LAYER_ORDER, BACKGROUND_LAYER_ORDER] },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.BACKGROUND_GROUP }
          ),
          documentElement.animate(
            { opacity: [Opacity.Hidden, Opacity.Hidden] },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.OLD_BACKGROUND_IMAGE }
          ),
          documentElement.animate(
            { opacity: [Opacity.Visible, Opacity.Visible] },
            { ...drivenAnimationOptions, pseudoElement: PageSlideService.NEW_BACKGROUND_IMAGE }
          )
        ]
          .concat(
            leavingLayers.flatMap((layer: NamedLayer) =>
              PageSlideService.getLayerAnimations({
                layer,
                imagePseudoElement: ViewTransitionPseudoElement.Old,
                fromShift: NO_SLIDE_SHIFT,
                toShift: -slideDistance,
                options: drivenAnimationOptions
              })
            )
          )
          .concat(
            enteringLayers.flatMap((layer: NamedLayer) =>
              PageSlideService.getLayerAnimations({
                layer,
                imagePseudoElement: ViewTransitionPseudoElement.New,
                fromShift: slideDistance,
                toShift: NO_SLIDE_SHIFT,
                options: drivenAnimationOptions
              })
            )
          )
          .concat(
            Array.from(
              new Set<string>(
                continuedAnimations.map((continuedAnimation: ContinuedAnimation) => continuedAnimation.oldImage)
              ),
              (oldImage: string) =>
                documentElement.animate(
                  { opacity: [Opacity.Visible, Opacity.Visible] },
                  { ...drivenAnimationOptions, pseudoElement: oldImage }
                )
            )
          )
          .concat(
            Array.from(
              new Set<string>(
                continuedAnimations
                  .map((continuedAnimation: ContinuedAnimation) => continuedAnimation.group)
                  .concat(exitPlaybacks.flatMap((exitPlayback: ItemPlayback) => exitPlayback.itemGroups.flat()))
              ),
              (leavingGroup: string) =>
                documentElement.animate(
                  { zIndex: [LEAVING_LAYER_ORDER, LEAVING_LAYER_ORDER] },
                  { ...drivenAnimationOptions, pseudoElement: leavingGroup }
                )
            )
          )
          .concat(
            this.getItemAnimations({
              names: namedExits.flatMap((namedExit: NamedItems) => namedExit.names),
              imagePseudoElement: ViewTransitionPseudoElement.Old,
              fromShift: NO_SLIDE_SHIFT,
              toShift: -slideDistance,
              options: drivenAnimationOptions
            })
          )
          .concat(
            this.getItemAnimations({
              names: entrances.flatMap((entrance: NamedItems) => entrance.names),
              imagePseudoElement: ViewTransitionPseudoElement.New,
              fromShift: slideDistance,
              toShift: NO_SLIDE_SHIFT,
              options: drivenAnimationOptions
            })
          );
        drivenAnimations.forEach((drivenAnimation: Animation) => {
          drivenAnimation.pause();
        });
        const itemAnimations = exitPlaybacks
          .concat(
            entrances.map((namedItems: NamedItems): ItemPlayback => ({
              preparation: namedItems.preparation,
              itemGroups: PageSlideService.getItemGroups({ namedItems, layers: enteringLayers })
            }))
          )
          .flatMap(({ preparation, itemGroups }: ItemPlayback) =>
            preparation.play({ itemGroups, durationMilliseconds: DEFAULT_SLIDE_DURATION_MILLISECONDS })
          );
        itemAnimations.forEach((itemAnimation: AnimationPlaybackControls) => {
          itemAnimation.pause();
        });
        this.slideAnimations.set({
          drivenAnimations,
          continuedAnimations: continuedAnimations.map(
            ({ oldImage, keyframes, timing, currentTime }: ContinuedAnimation): Animation => {
              const continuedAnimation = documentElement.animate(keyframes, {
                ...timing,
                fill: HOLDING_FILL_MODE,
                pseudoElement: oldImage
              });
              continuedAnimation.currentTime = currentTime + performance.now() - captureTimeStamp;

              return continuedAnimation;
            }
          ),
          itemAnimations
        });
        this.applyProgress(drivenSlide.progress.get());

        if (this.isSlideCompleted()) {
          this.completeSlide();
          return;
        }

        if (!this.isSlideReleased()) {
          return;
        }

        this.settleReleasedSlide();
      },
      () => {
        this.finishSliding(transition);
      }
    );
  }

  private getItemAnimations({
    names,
    imagePseudoElement,
    fromShift,
    toShift,
    options
  }: GetItemAnimationsParameters): readonly Animation[] {
    return names.flatMap((name: string) => [
      this.document.documentElement.animate(
        {
          translate: [fromShift, toShift].map((shift: number) =>
            [ZERO_LENGTH, getPixelLength(shift)].join(CSS_VALUE_SEPARATOR)
          )
        },
        {
          ...options,
          pseudoElement: PageSlideService.getViewTransitionPseudoElement({
            pseudoElement: ViewTransitionPseudoElement.Group,
            name
          })
        }
      ),
      this.document.documentElement.animate(
        { opacity: [Opacity.Visible, Opacity.Visible] },
        {
          ...options,
          pseudoElement: PageSlideService.getViewTransitionPseudoElement({ pseudoElement: imagePseudoElement, name })
        }
      )
    ]);
  }

  private finishDrivenSlide(drivenSlide: DrivenSlide): void {
    drivenSlide.progress.destroy();
    const ownAnimations = this.drivenSlide() === drivenSlide ? this.slideAnimations() : null;
    if (ownAnimations !== null) {
      ownAnimations.drivenAnimations.concat(ownAnimations.continuedAnimations).forEach((animation: Animation) => {
        animation.cancel();
      });
      ownAnimations.itemAnimations.forEach((itemAnimation: AnimationPlaybackControls) => {
        itemAnimation.cancel();
      });
    }

    this.finishSliding(drivenSlide.transition);
  }

  private getProgressVelocityPixelsPerMillisecond(drivenSlide: DrivenSlide): number {
    const progressVelocityPixelsPerMillisecond = millisecondsToSeconds(
      Math.abs(drivenSlide.progress.getVelocity()) * Math.abs(drivenSlide.slideDistance)
    );

    return progressVelocityPixelsPerMillisecond > NO_VELOCITY
      ? progressVelocityPixelsPerMillisecond
      : drivenSlide.initialVelocityPixelsPerMillisecond;
  }

  private applyProgress(unclampedProgress: number): void {
    const progress = getClampedValue({ value: unclampedProgress, minimum: NO_PROGRESS, maximum: FULL_PROGRESS });
    const drivenSlide = this.drivenSlide();
    const slideAnimations = this.slideAnimations();
    if (drivenSlide === null) {
      return;
    }

    this.writableRemainingSlideDistance.set(drivenSlide.slideDistance * (FULL_PROGRESS - progress));
    if (slideAnimations === null) {
      return;
    }

    slideAnimations.drivenAnimations.forEach((drivenAnimation: Animation) => {
      drivenAnimation.currentTime = progress * DRIVEN_TIMELINE_DURATION_MILLISECONDS;
    });
    slideAnimations.itemAnimations.forEach((itemAnimation: AnimationPlaybackControls) => {
      itemAnimation.time = progress * millisecondsToSeconds(DEFAULT_SLIDE_DURATION_MILLISECONDS);
    });
  }

  private settleReleasedSlide(): void {
    const drivenSlide = this.drivenSlide();
    if (drivenSlide === null) {
      return;
    }

    const slideLength = Math.abs(drivenSlide.slideDistance);
    const remainingDistance = Math.abs(FULL_PROGRESS - drivenSlide.progress.get()) * slideLength;
    const velocityPixelsPerMillisecond = this.getProgressVelocityPixelsPerMillisecond(drivenSlide);
    const durationMilliseconds =
      velocityPixelsPerMillisecond > NO_VELOCITY
        ? getClampedValue({
            value: (SLIDE_EASING_INITIAL_SLOPE * remainingDistance) / velocityPixelsPerMillisecond,
            minimum: MINIMUM_SLIDE_DURATION_MILLISECONDS,
            maximum: MAXIMUM_SLIDE_DURATION_MILLISECONDS
          })
        : DEFAULT_SLIDE_DURATION_MILLISECONDS;

    this.progressAnimation()?.stop();
    this.progressAnimation.set(
      animate(drivenSlide.progress, FULL_PROGRESS, {
        duration: millisecondsToSeconds(durationMilliseconds),
        ease: EASE_OUT_CUBIC,
        onComplete: () => {
          this.completeSlide();
        }
      })
    );
  }

  private completeSlide(): void {
    this.releaseIdleDebouncer.cancel();
    this.isSlideCompleted.set(true);
    const slideAnimations = this.slideAnimations();
    if (slideAnimations === null) {
      return;
    }

    slideAnimations.itemAnimations.forEach((itemAnimation: AnimationPlaybackControls) => {
      itemAnimation.complete();
    });
    this.document
      .getAnimations()
      .filter(
        (animation: Animation) =>
          animation.effect instanceof KeyframeEffect &&
          animation.effect.pseudoElement?.startsWith(VIEW_TRANSITION_PSEUDO_ELEMENT_PREFIX) === true
      )
      .forEach((animation: Animation) => {
        animation.finish();
      });
  }

  private nameElement({ element, namePrefix }: NameElementParameters): string {
    this.viewTransitionNameCount += 1;
    const name = `${namePrefix}${this.viewTransitionNameCount}`;
    this.renderer.setStyle(element, VIEW_TRANSITION_NAME_PROPERTY, name, RendererStyleFlags2.DashCase);

    return name;
  }

  private unnameElements(elements: readonly Element[]): void {
    elements.forEach((element: Element) => {
      this.renderer.removeStyle(element, VIEW_TRANSITION_NAME_PROPERTY, RendererStyleFlags2.DashCase);
    });
  }

  private finishSliding(transition: ViewTransition): void {
    if (this.runningTransition() !== transition) {
      return;
    }

    this.progressAnimation()?.stop();
    this.releaseIdleDebouncer.cancel();
    this.drivenSlide.set(null);
    this.slideAnimations.set(null);
    this.progressAnimation.set(null);
    this.isSlideReleased.set(false);
    this.isSlideCompleted.set(false);
    this.isSlideFinishing.set(false);
    this.writableRemainingSlideDistance.set(NO_REMAINING_SLIDE_DISTANCE);
    this.renderer.removeClass(this.document.documentElement, DocumentElementClass.ScrollLock);
    this.runningTransition.set(null);
    this.unnameElements(Array.from(this.layers));
    this.unnameElements(this.entrances().flatMap((entrance: NamedItems) => entrance.preparation.elements));
    this.enteringLayers.set([]);
    this.entrances.set([]);
    this.unnameElements(
      [this.pageContentElement(), this.backgroundElement()].filter((element: Element | null) => element !== null)
    );
  }

  private static getLayerAnimations({
    layer,
    imagePseudoElement,
    fromShift,
    toShift,
    options
  }: GetLayerAnimationsParameters): readonly Animation[] {
    return [
      layer.element.ownerDocument.documentElement.animate(
        {
          translate: [fromShift, toShift].map((shift: number) =>
            [ZERO_LENGTH, getPixelLength(shift)].join(CSS_VALUE_SEPARATOR)
          ),
          backdropFilter: [layer.backdropFilter, layer.backdropFilter],
          borderRadius: [layer.borderRadius, layer.borderRadius]
        },
        {
          ...options,
          pseudoElement: PageSlideService.getViewTransitionPseudoElement({
            pseudoElement: ViewTransitionPseudoElement.Group,
            name: layer.name
          })
        }
      ),
      layer.element.ownerDocument.documentElement.animate(
        { opacity: [Opacity.Visible, Opacity.Visible] },
        {
          ...options,
          pseudoElement: PageSlideService.getViewTransitionPseudoElement({
            pseudoElement: imagePseudoElement,
            name: layer.name
          })
        }
      )
    ];
  }

  private static getTranslateAxes(translate: string): readonly string[] {
    if (translate === NONE_KEYWORD) {
      return NO_TRANSLATE_AXES;
    }

    const translateAxes: readonly string[] = translate.match(TRANSLATE_AXIS_PATTERN) ?? [];
    if (translateAxes.length === 0 || translateAxes.length > NO_TRANSLATE_AXES.length) {
      throw new Error(`Expected a translate of one to three axes, but got [${translate}]`);
    }

    return translateAxes.concat(NO_TRANSLATE_AXES.slice(translateAxes.length));
  }

  private static getViewTransitionPseudoElement({
    pseudoElement,
    name
  }: GetViewTransitionPseudoElementParameters): string {
    return `::${pseudoElement}(${name})`;
  }

  private static getTranslateYTransform(distance: number): string {
    return `translateY(${getPixelLength(distance)})`;
  }

  private static getNamedLayer({ element, name }: NamedElement): NamedLayer {
    const { backdropFilter, borderRadius } = getDefaultView(element.ownerDocument).getComputedStyle(element);

    return { element, name, backdropFilter, borderRadius };
  }

  private static getItemGroups({ namedItems, layers }: GetItemGroupsParameters): readonly (readonly string[])[] {
    return namedItems.preparation.elements.map((itemElement: Element, index: number) =>
      [namedItems.names[index]]
        .concat(
          layers
            .filter((layer: NamedLayer) => itemElement.contains(layer.element))
            .map((layer: NamedLayer) => layer.name)
        )
        .map((name: string) =>
          PageSlideService.getViewTransitionPseudoElement({ pseudoElement: ViewTransitionPseudoElement.Group, name })
        )
    );
  }
}
