import { DOCUMENT, DestroyRef, RendererFactory2, Service, computed, inject, signal } from '@angular/core';
import { Subject, filter } from 'rxjs';
import { WheelGestures, type VectorXYZ, type WheelEventState } from 'wheel-gestures';
import { DocumentElementClass } from '../../declarations/enums/document-element-class.enum';
import { EventName } from '../../declarations/enums/event-name.enum';
import { KeyboardKey } from '../../declarations/enums/keyboard-key.enum';
import { PageDirection } from '../../declarations/enums/page-direction.enum';
import { PointerType } from '../../declarations/enums/pointer-type.enum';
import { type PageEdgeStop } from '../../declarations/interfaces/page-edge-stop.interface';
import { type PageNavigationInformation } from '../../declarations/interfaces/page-navigation-information.interface';
import { type ScrollMeasurement } from '../../declarations/interfaces/scroll-measurement.interface';
import { getDefaultView } from '../../utilities/get-default-view.utility';
import { getScrollMeasurement } from '../../utilities/get-scroll-measurement.utility';
import { isAtPageEnd } from '../../utilities/is-at-page-end.utility';
import { isAtPageStart } from '../../utilities/is-at-page-start.utility';
import { PageSlideService } from './page-slide.service';

const NO_DISTANCE = 0;
const TOUCH_PUSH_THRESHOLD_PIXELS = 24;
const MOMENTUM_PUSH_MINIMUM_VELOCITY_PIXELS_PER_MILLISECOND = 4;
const SCROLL_VELOCITY_WINDOW_MILLISECONDS = 100;
const ARRIVAL_INTERVAL_SAMPLE_OFFSET = -2;
const WHEEL_DRIVE_WINDOW_MILLISECONDS = 100;
const SINGLE_TOUCH_COUNT = 1;
const INTERACTIVE_ELEMENT_SELECTOR =
  "a[href], button, input, select, textarea, summary, [contenteditable], [role='button'], [role='link']";
const PAGE_DIRECTION_BY_KEY: ReadonlyMap<string, PageDirection> = new Map<string, PageDirection>([
  [KeyboardKey.ArrowDown, PageDirection.Next],
  [KeyboardKey.PageDown, PageDirection.Next],
  [KeyboardKey.End, PageDirection.Next],
  [KeyboardKey.Space, PageDirection.Next],
  [KeyboardKey.ArrowUp, PageDirection.Previous],
  [KeyboardKey.PageUp, PageDirection.Previous],
  [KeyboardKey.Home, PageDirection.Previous]
]);
const PAGE_DIRECTION_BY_SHIFTED_KEY: ReadonlyMap<string, PageDirection> = new Map<string, PageDirection>(
  Array.from(PAGE_DIRECTION_BY_KEY).concat([[KeyboardKey.Space, PageDirection.Previous]])
);
const enum GestureTailSource {
  Wheel = 'wheel',
  Touch = 'touch'
}

const BLOCKING_MODIFIER_FLAGS = ['altKey', 'ctrlKey', 'metaKey'] as const;

type BlockingModifierFlag = (typeof BLOCKING_MODIFIER_FLAGS)[number];

interface TouchAnchor {
  readonly clientX: number;
  readonly clientY: number;
}

interface TouchSample {
  readonly clientY: number;
  readonly timeStamp: DOMHighResTimeStamp;
}

interface ScrollSample {
  readonly scrollPosition: number;
  readonly timeStamp: DOMHighResTimeStamp;
}

interface GetRequestedDirectionParameters {
  readonly pushDistance: number;
  readonly sidewaysDistance: number;
}

interface GetPushedDirectionParameters {
  readonly requestedDirection: PageDirection | null;
  readonly measurement: ScrollMeasurement;
}

@Service({ autoProvided: false })
export class PageEdgeGestureService {
  private readonly destroyRef = inject(DestroyRef);

  private readonly pageSlideService = inject(PageSlideService);

  private readonly isSuspended = signal(false);

  private readonly edgePushes = new Subject<PageNavigationInformation>();

  private readonly gestureTailSource = signal<GestureTailSource | null>(null);

  private readonly gestureStartEvents = new Subject<void>();

  public readonly gestureStarts = this.gestureStartEvents.asObservable();

  public readonly isAbsorbingGestureTail = computed(() => this.gestureTailSource() !== null);

  public readonly pushes = this.edgePushes.pipe(filter(() => !this.isSuspended() && !this.isAbsorbingGestureTail()));

  private readonly edgeStopEvents = new Subject<PageEdgeStop>();

  private readonly activeTouchIdentifier = signal<number | null>(null);

  public readonly edgeStops = this.edgeStopEvents.pipe(
    filter(() => !this.isSuspended() && !this.isAbsorbingGestureTail() && this.activeTouchIdentifier() === null)
  );

  private readonly activeTouchAbortController = signal<AbortController | null>(null);

  private readonly touchEdgeAnchor = signal<TouchAnchor | null>(null);

  private readonly isTouchPushConsumed = signal(false);

  private readonly lastTouchSample = signal<TouchSample | null>(null);

  private readonly recentScrollSamples = signal<readonly ScrollSample[]>([]);

  private readonly isMomentumScrollInput = signal(false);

  private readonly lastWheelTimeStamp = signal<DOMHighResTimeStamp | null>(null);

  private readonly wheelGestures = WheelGestures({
    preventWheelAction: false,
    reverseSign: false
  });

  private readonly renderer = inject(RendererFactory2).createRenderer(null, null);

  private readonly document = inject(DOCUMENT);

  private readonly documentElement = this.document.documentElement;

  private readonly isWheelGestureActive = signal(false);

  private readonly isKeyRepeatAbsorbed = signal(false);

  private readonly isMomentumStoppedAtEdges = signal(false);

  public observe(): void {
    const defaultView = getDefaultView(this.document);
    const abortController = new AbortController();
    const listenerOptions: AddEventListenerOptions = {
      passive: true,
      signal: abortController.signal
    };

    const removeWheelGestureBoundaryListener = this.wheelGestures.on(
      EventName.Wheel,
      ({ isStart, isEnding }: WheelEventState) => {
        if (isStart) {
          this.isWheelGestureActive.set(true);
          this.gestureStartEvents.next();
        }

        if (isStart && this.gestureTailSource() === GestureTailSource.Touch) {
          this.releaseGestureTail();
          return;
        }

        if (!isEnding) {
          return;
        }

        this.isWheelGestureActive.set(false);
        this.releaseGestureTail();
      }
    );
    const removeWheelGestureListener = this.wheelGestures.on(
      EventName.Wheel,
      ({ isStart, isEnding, axisDelta, axisVelocity, axisMovement, event }: WheelEventState) => {
        if (event.ctrlKey === true) {
          return;
        }

        this.isMomentumScrollInput.set(true);
        this.lastWheelTimeStamp.set(event.timeStamp);
        const [, verticalDelta]: VectorXYZ = axisDelta;
        const isSliding = this.pageSlideService.isSliding();
        if (isSliding && isEnding) {
          this.pageSlideService.drive(verticalDelta);
          this.pageSlideService.release();
          return;
        }

        if (isSliding) {
          this.pageSlideService.drive(verticalDelta);
          return;
        }

        const [horizontalMovement, verticalMovement]: VectorXYZ = axisMovement;
        const [, verticalVelocity]: VectorXYZ = axisVelocity;
        const velocityPixelsPerMillisecond = Math.abs(verticalVelocity);
        if (
          !isStart &&
          (this.isMomentumStoppedAtEdges() ||
            velocityPixelsPerMillisecond < MOMENTUM_PUSH_MINIMUM_VELOCITY_PIXELS_PER_MILLISECOND)
        ) {
          return;
        }

        const pushedDirection = PageEdgeGestureService.getPushedDirection({
          requestedDirection: PageEdgeGestureService.getRequestedDirection({
            pushDistance: verticalMovement,
            sidewaysDistance: horizontalMovement
          }),
          measurement: getScrollMeasurement(this.document)
        });
        if (pushedDirection === null) {
          return;
        }

        this.edgePushes.next({
          direction: pushedDirection,
          velocityPixelsPerMillisecond: isStart ? null : velocityPixelsPerMillisecond,
          isGestureDriven: true
        });
      }
    );
    this.wheelGestures.observe(defaultView);

    defaultView.addEventListener(
      EventName.Scroll,
      (event: Event) => {
        const measurement = getScrollMeasurement(this.document);
        const recentScrollSamples = this.recentScrollSamples()
          .filter(
            (scrollSample: ScrollSample) =>
              event.timeStamp - scrollSample.timeStamp <= SCROLL_VELOCITY_WINDOW_MILLISECONDS
          )
          .concat([{ scrollPosition: measurement.scrollPosition, timeStamp: event.timeStamp }]);
        this.recentScrollSamples.set(recentScrollSamples);

        const [oldestScrollSample]: readonly ScrollSample[] = recentScrollSamples;
        if (oldestScrollSample === undefined || event.timeStamp <= oldestScrollSample.timeStamp) {
          return;
        }

        const scrollDistance = measurement.scrollPosition - oldestScrollSample.scrollPosition;
        const velocityPixelsPerMillisecond =
          Math.abs(scrollDistance) / (event.timeStamp - oldestScrollSample.timeStamp);
        const pushedDirection = PageEdgeGestureService.getPushedDirection({
          requestedDirection: PageEdgeGestureService.getRequestedDirection({
            pushDistance: scrollDistance,
            sidewaysDistance: NO_DISTANCE
          }),
          measurement
        });
        if (!this.isMomentumScrollInput() || pushedDirection === null) {
          return;
        }

        if (this.isMomentumStoppedAtEdges()) {
          const [arrivalStartScrollSample = oldestScrollSample]: readonly ScrollSample[] =
            recentScrollSamples.slice(ARRIVAL_INTERVAL_SAMPLE_OFFSET);
          this.recentScrollSamples.set([]);
          this.edgeStopEvents.next({
            direction: pushedDirection,
            velocityPixelsPerMillisecond:
              Math.abs(measurement.scrollPosition - arrivalStartScrollSample.scrollPosition) /
              (event.timeStamp - arrivalStartScrollSample.timeStamp)
          });
          return;
        }

        if (velocityPixelsPerMillisecond < MOMENTUM_PUSH_MINIMUM_VELOCITY_PIXELS_PER_MILLISECOND) {
          return;
        }

        this.recentScrollSamples.set([]);
        const lastWheelTimeStamp = this.lastWheelTimeStamp();
        this.edgePushes.next({
          direction: pushedDirection,
          velocityPixelsPerMillisecond,
          isGestureDriven:
            lastWheelTimeStamp !== null && event.timeStamp - lastWheelTimeStamp <= WHEEL_DRIVE_WINDOW_MILLISECONDS
        });
      },
      listenerOptions
    );

    defaultView.addEventListener(
      EventName.TouchStart,
      (event: TouchEvent) => {
        const [startedTouch]: readonly Touch[] = Array.from(event.changedTouches);
        if (startedTouch === undefined) {
          throw new Error('Expected a touch start to change at least one touch');
        }

        if (event.touches.length > SINGLE_TOUCH_COUNT) {
          return;
        }

        this.isMomentumScrollInput.set(true);
        const measurement = getScrollMeasurement(this.document);
        this.activeTouchIdentifier.set(startedTouch.identifier);
        this.activeTouchAbortController()?.abort();
        const activeTouchAbortController = new AbortController();
        this.activeTouchAbortController.set(activeTouchAbortController);
        const activeTouchListenerOptions: AddEventListenerOptions = {
          passive: true,
          signal: AbortSignal.any([abortController.signal, activeTouchAbortController.signal])
        };
        startedTouch.target.addEventListener(
          EventName.TouchEnd,
          (touchEndEvent: Event) => {
            this.endTouch(touchEndEvent);
          },
          activeTouchListenerOptions
        );
        startedTouch.target.addEventListener(
          EventName.TouchCancel,
          (touchCancelEvent: Event) => {
            this.endTouch(touchCancelEvent);
          },
          activeTouchListenerOptions
        );
        this.touchEdgeAnchor.set(
          isAtPageStart(measurement) || isAtPageEnd(measurement)
            ? { clientX: startedTouch.clientX, clientY: startedTouch.clientY }
            : null
        );
        this.isTouchPushConsumed.set(false);
        this.lastTouchSample.set({ clientY: startedTouch.clientY, timeStamp: event.timeStamp });
      },
      listenerOptions
    );
    defaultView.addEventListener(
      EventName.TouchMove,
      (event: TouchEvent) => {
        const activeTouch = this.getActiveTouch(event);
        if (activeTouch === undefined) {
          return;
        }

        const previousTouchSample = this.lastTouchSample();
        if (previousTouchSample === null) {
          throw new Error('Expected a touch start to record the first sample of the active touch');
        }

        this.lastTouchSample.set({ clientY: activeTouch.clientY, timeStamp: event.timeStamp });
        if (this.pageSlideService.isSliding()) {
          this.pageSlideService.drive(previousTouchSample.clientY - activeTouch.clientY);
          return;
        }

        if (this.isTouchPushConsumed()) {
          return;
        }

        const anchor = this.touchEdgeAnchor();
        if (anchor === null) {
          return;
        }

        const pushDistance = anchor.clientY - activeTouch.clientY;
        const sidewaysDistance = anchor.clientX - activeTouch.clientX;
        if (Math.max(Math.abs(pushDistance), Math.abs(sidewaysDistance)) < TOUCH_PUSH_THRESHOLD_PIXELS) {
          return;
        }

        if (Math.abs(sidewaysDistance) >= Math.abs(pushDistance)) {
          this.isTouchPushConsumed.set(true);
          return;
        }

        const pushedDirection = PageEdgeGestureService.getPushedDirection({
          requestedDirection: PageEdgeGestureService.getRequestedDirection({ pushDistance, sidewaysDistance }),
          measurement: getScrollMeasurement(this.document)
        });
        if (pushedDirection === null) {
          return;
        }

        this.isTouchPushConsumed.set(true);
        this.edgePushes.next({
          direction: pushedDirection,
          velocityPixelsPerMillisecond:
            event.timeStamp > previousTouchSample.timeStamp
              ? Math.abs(activeTouch.clientY - previousTouchSample.clientY) /
                (event.timeStamp - previousTouchSample.timeStamp)
              : null,
          isGestureDriven: true
        });
      },
      listenerOptions
    );

    defaultView.addEventListener(
      EventName.PointerDown,
      (event: PointerEvent) => {
        this.releaseGestureTail();
        this.gestureStartEvents.next();
        if (event.pointerType === PointerType.Touch) {
          return;
        }

        this.isMomentumScrollInput.set(false);
      },
      listenerOptions
    );

    defaultView.addEventListener(
      EventName.KeyDown,
      (event: KeyboardEvent) => {
        if (!event.repeat) {
          this.isKeyRepeatAbsorbed.set(false);
          this.releaseGestureTail();
          this.gestureStartEvents.next();
          return;
        }

        if (!this.isKeyRepeatAbsorbed() || !PAGE_DIRECTION_BY_KEY.has(event.key)) {
          return;
        }

        event.preventDefault();
      },
      { signal: abortController.signal }
    );
    defaultView.addEventListener(
      EventName.KeyDown,
      (event: KeyboardEvent) => {
        this.isMomentumScrollInput.set(false);
        if (
          event.defaultPrevented ||
          event.repeat ||
          BLOCKING_MODIFIER_FLAGS.some((modifierFlag: BlockingModifierFlag) => event[modifierFlag]) ||
          (event.target instanceof Element && event.target.closest(INTERACTIVE_ELEMENT_SELECTOR) !== null)
        ) {
          return;
        }

        const requestedDirection =
          (event.shiftKey ? PAGE_DIRECTION_BY_SHIFTED_KEY : PAGE_DIRECTION_BY_KEY).get(event.key) ?? null;
        const pushedDirection = PageEdgeGestureService.getPushedDirection({
          requestedDirection,
          measurement: getScrollMeasurement(this.document)
        });
        if (pushedDirection === null) {
          return;
        }

        event.preventDefault();
        this.edgePushes.next({
          direction: pushedDirection,
          velocityPixelsPerMillisecond: null,
          isGestureDriven: false
        });
      },
      { signal: abortController.signal }
    );

    this.destroyRef.onDestroy(() => {
      removeWheelGestureBoundaryListener();
      removeWheelGestureListener();
      this.wheelGestures.disconnect();
      abortController.abort();
      this.releaseGestureTail();
      this.edgePushes.complete();
      this.edgeStopEvents.complete();
      this.gestureStartEvents.complete();
    });
  }

  public suspend(): void {
    this.isSuspended.set(true);
  }

  public absorbGestureTail(): void {
    this.isKeyRepeatAbsorbed.set(true);
    if (this.isWheelGestureActive()) {
      this.lockGestureTail(GestureTailSource.Wheel);
      return;
    }

    if (this.activeTouchIdentifier() === null) {
      return;
    }

    this.lockGestureTail(GestureTailSource.Touch);
  }

  public releaseGestureTail(): void {
    if (this.gestureTailSource() === null) {
      return;
    }

    this.gestureTailSource.set(null);
    this.renderer.removeClass(this.documentElement, DocumentElementClass.GestureTailLock);
  }

  public stopMomentumAtEdges(): void {
    this.isMomentumStoppedAtEdges.set(true);
  }

  public releaseMomentumAtEdges(): void {
    this.isMomentumStoppedAtEdges.set(false);
  }

  public resume(): void {
    this.isSuspended.set(false);
    this.touchEdgeAnchor.set(null);
    this.recentScrollSamples.set([]);
  }

  private endTouch(event: Event): void {
    if (!(event instanceof TouchEvent)) {
      throw new Error(`Expected a touch end listener to receive a touch event, but got [${event.type}]`);
    }

    if (this.getActiveTouch(event) === undefined) {
      return;
    }

    this.activeTouchAbortController()?.abort();
    this.activeTouchAbortController.set(null);
    this.activeTouchIdentifier.set(null);
    this.touchEdgeAnchor.set(null);
    this.pageSlideService.release();
  }

  private lockGestureTail(source: GestureTailSource): void {
    this.gestureTailSource.set(source);
    this.renderer.addClass(this.documentElement, DocumentElementClass.GestureTailLock);
  }

  private getActiveTouch(event: TouchEvent): Touch | undefined {
    return Array.from(event.changedTouches).find((touch: Touch) => touch.identifier === this.activeTouchIdentifier());
  }

  private static getPushedDirection({
    requestedDirection,
    measurement
  }: GetPushedDirectionParameters): PageDirection | null {
    if (requestedDirection === PageDirection.Next && isAtPageEnd(measurement)) {
      return PageDirection.Next;
    }

    if (requestedDirection === PageDirection.Previous && isAtPageStart(measurement)) {
      return PageDirection.Previous;
    }

    return null;
  }

  private static getRequestedDirection({
    pushDistance,
    sidewaysDistance
  }: GetRequestedDirectionParameters): PageDirection | null {
    if (Math.abs(sidewaysDistance) >= Math.abs(pushDistance)) {
      return null;
    }

    if (pushDistance > NO_DISTANCE) {
      return PageDirection.Next;
    }

    return PageDirection.Previous;
  }
}
