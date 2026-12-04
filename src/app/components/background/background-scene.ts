import { type ErrorHandler } from '@angular/core';
import { Debouncer } from '@tanstack/pacer';
import { type } from 'arktype';
import {
  cubicBezier,
  easeOut,
  interpolate,
  motionValue,
  springValue,
  type MotionValue,
  type SingleTransformer,
  type SpringOptions
} from 'motion';
import {
  Color,
  FloatType,
  MathUtils,
  NearestFilter,
  QuadMesh,
  RenderTarget,
  Timer,
  Vector2,
  WebGPURenderer,
  type RenderTargetOptions
} from 'three/webgpu';
import { PRIMARY_POINTER_BUTTON } from '../../../declarations/constants/primary-pointer-button';
import { EventName } from '../../../declarations/enums/event-name.enum';
import { PointerType } from '../../../declarations/enums/pointer-type.enum';
import { type BackgroundPlaneState } from '../../../declarations/interfaces/background-plane-state.interface';
import { type BackgroundState } from '../../../declarations/interfaces/background-state.interface';
import { type BackgroundWave } from '../../../declarations/interfaces/background-wave.interface';
import { type RectSize } from '../../../declarations/types/rect-size.type';
import { getDefaultView } from '../../../utilities/get-default-view.utility';
import { getReducedMotionMediaQueryList } from '../../../utilities/get-reduced-motion-media-query-list.utility';
import { BackgroundFillMaterial } from './background-fill.material';
import { BackgroundGridPass } from './background-grid-pass';
import { BackgroundPlaneNodes } from './background-plane-nodes';
import { FILL_STATE_CELL_ROW_COUNT } from './fill-state-cell-row-count';
import { FILL_STATE_CELLS_PER_TEXEL } from './fill-state-cells-per-texel';
import { FILL_STATE_COLUMN_COUNT } from './fill-state-column-count';
import { FULL_ENERGY } from './full-energy';
import { NO_ENERGY } from './no-energy';
import { WAVE_SLOT_COUNT } from './wave-slot-count';

const RESIZE_OBSERVER_ENTRIES_DEBOUNCE_TIME_MILLISECONDS = 250;
const ACCENT_COLOR_PROPERTY_NAME = '--accent-color';
const FLOAT_COLOR_BUFFER_EXTENSION_NAME = 'EXT_color_buffer_float';
const STROKE_WIDTH = 10;
const CELL_SIZE = 100;
const DEFAULT_MAXIMUM_TEXTURE_DIMENSION = 8192;
const FILL_STATE_REPEAT_DISTANCE = CELL_SIZE * FILL_STATE_CELL_ROW_COUNT;
const FILL_STATE_TEXEL_ROW_COUNT = FILL_STATE_CELL_ROW_COUNT / FILL_STATE_CELLS_PER_TEXEL;
const FILL_STATE_TARGET_OPTIONS: RenderTargetOptions = {
  minFilter: NearestFilter,
  magFilter: NearestFilter,
  depthBuffer: false,
  type: FloatType
};
const MILLISECONDS_PER_SECOND = 1000;
const STOPPED_AUTO_MOVEMENT_SPEED_FACTOR = 0;
const STOPPED_AUTO_MOVEMENT_DISTANCE_PER_MILLISECOND = 0;
const TILT_SPRING_STIFFNESS = 120;
const TILT_SPRING_DAMPING = 14;
const TILT_SPRING_MASS = 1;
const PAGE_APPEARANCE_SPRING_OPTIONS: SpringOptions = {
  visualDuration: 0.9,
  bounce: 0
};
const NO_POINTER_RELEASE_TIME_STAMP = Infinity;
const NO_PRESS_START_TIME_STAMP = Infinity;
const NO_PRESS_DURATION_MILLISECONDS = 0;
const CHARGE_EASING = cubicBezier(0.25, 1, 0.5, 1);
const NO_DENT_STRENGTH = 0;
const FULL_DENT_STRENGTH = 1;
const DENT_SPRING_OPTIONS: SpringOptions = {
  stiffness: 300,
  damping: 12,
  mass: 1
};
const MAXIMUM_FLASHES_PER_SECOND = 3;
const MINIMUM_FLASHING_WAVE_INTERVAL_MILLISECONDS = MILLISECONDS_PER_SECOND / MAXIMUM_FLASHES_PER_SECOND;
const MAXIMUM_NON_FLASHING_WAVE_POWER = 0.35;
const NO_FLASHING_WAVE_TIME_STAMP = -Infinity;
const INITIAL_PLANE_STATE: BackgroundPlaneState = {
  tilt: 0,
  gridOffset: 0,
  rowShift: 0
};

interface BackgroundSceneParameters {
  readonly canvas: HTMLCanvasElement;
  readonly host: HTMLElement;
  readonly movementStepDurationMilliseconds: number;
  readonly cellFillDurationMilliseconds: number;
  readonly cellFadeDurationMilliseconds: number;
  readonly cellChargeDurationMilliseconds: number;
  readonly cellWaveStepDurationMilliseconds: number;
  readonly cellWaveFadeDurationMilliseconds: number;
  readonly cellWaveReachCellCount: number;
  readonly cellWaveFillFadeSpeedFactor: number;
  readonly cellDentDurationMilliseconds: number;
  readonly cellDentRadiusFraction: number;
  readonly cellDentDepth: number;
  readonly cellDentShading: number;
  readonly cellGlowHeightFraction: number;
  readonly cellGlowLeanDegrees: number;
  readonly initialState: BackgroundState;
  readonly errorHandler: ErrorHandler;
}

interface BackgroundSceneFrame extends BackgroundState {
  readonly timeStamp: DOMHighResTimeStamp;
}

interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

export class BackgroundScene {
  private readonly renderer: WebGPURenderer;

  private readonly planeNodes = new BackgroundPlaneNodes(CELL_SIZE);

  private readonly gridPass: BackgroundGridPass;

  private readonly fillMaterial: BackgroundFillMaterial;

  private readonly fillQuad: QuadMesh;

  private fillStateSourceTarget = new RenderTarget(
    FILL_STATE_COLUMN_COUNT,
    FILL_STATE_TEXEL_ROW_COUNT,
    FILL_STATE_TARGET_OPTIONS
  );

  private fillStateDestinationTarget = this.fillStateSourceTarget.clone();

  private isRendererInitialized = false;

  private isFillStateRenderable = false;

  private readonly errorHandler: ErrorHandler;

  private readonly waveLifetimeMilliseconds: number;

  private readonly validateResizeObserverEntries = type([type.instanceOf(ResizeObserverEntry)]);

  private readonly resizeDebouncer = new Debouncer(
    (entries: ResizeObserverEntry[]) => {
      const [observedEntry] = this.validateResizeObserverEntries.assert(entries);
      this.resize(observedEntry.contentRect);
    },
    { wait: RESIZE_OBSERVER_ENTRIES_DEBOUNCE_TIME_MILLISECONDS }
  );

  private readonly resizeObserver: ResizeObserver;

  private readonly disposalController = new AbortController();

  private readonly timer = new Timer();

  private readonly ownerDocument: Document;

  private readonly reducedMotionMediaQueryList: MediaQueryList;

  private readonly targetTiltMotionValue: MotionValue<number>;

  private readonly springTiltMotionValue: MotionValue<number>;

  private readonly targetLineReductionMotionValue: MotionValue<number>;

  private readonly springLineReductionMotionValue: MotionValue<number>;

  private readonly targetFillBrightnessMotionValue: MotionValue<number>;

  private readonly springFillBrightnessMotionValue: MotionValue<number>;

  private readonly getChargeLevel: SingleTransformer<number, number>;

  private readonly getDentStrength: SingleTransformer<number, number>;

  private readonly targetDentStrengthMotionValue = motionValue(NO_DENT_STRENGTH);

  private readonly springDentStrengthMotionValue = springValue(this.targetDentStrengthMotionValue, DENT_SPRING_OPTIONS);

  private readonly dentCenter = new Vector2();

  private readonly autoMovementDistancePerMillisecond: number;

  private autoMovementOffset = 0;

  private readonly pointerPosition = new Vector2();

  private isPointerPresent = false;

  private pointerReleaseTimeStamp = NO_POINTER_RELEASE_TIME_STAMP;

  private activeTouchIdentifier: number | null = null;

  private pressStartTimeStamp = NO_PRESS_START_TIME_STAMP;

  private lastFlashingWaveTimeStamp = NO_FLASHING_WAVE_TIME_STAMP;

  private waves: readonly BackgroundWave[] = [];

  private readonly previousPointerPosition = new Vector2();

  private isPreviousPointerPresent = false;

  private lastRenderedPlaneState = INITIAL_PLANE_STATE;

  constructor({
    canvas,
    host,
    movementStepDurationMilliseconds,
    cellFillDurationMilliseconds,
    cellFadeDurationMilliseconds,
    cellChargeDurationMilliseconds,
    cellWaveStepDurationMilliseconds,
    cellWaveFadeDurationMilliseconds,
    cellWaveReachCellCount,
    cellWaveFillFadeSpeedFactor,
    cellDentDurationMilliseconds,
    cellDentRadiusFraction,
    cellDentDepth,
    cellDentShading,
    cellGlowHeightFraction,
    cellGlowLeanDegrees,
    initialState,
    errorHandler
  }: BackgroundSceneParameters) {
    const ownerDocument = canvas.ownerDocument;
    const defaultView = getDefaultView(ownerDocument);
    const waveFillFadeDurationMilliseconds = cellFadeDurationMilliseconds / cellWaveFillFadeSpeedFactor;

    this.ownerDocument = ownerDocument;
    this.reducedMotionMediaQueryList = getReducedMotionMediaQueryList(ownerDocument);
    this.errorHandler = errorHandler;
    this.renderer = new WebGPURenderer({
      powerPreference: 'low-power',
      antialias: false,
      stencil: false,
      depth: true,
      canvas,
      alpha: true
    });

    this.gridPass = new BackgroundGridPass({
      planeNodes: this.planeNodes,
      fillState: this.fillStateDestinationTarget.texture,
      strokeColor: new Color(
        defaultView.getComputedStyle(ownerDocument.documentElement).getPropertyValue(ACCENT_COLOR_PROPERTY_NAME).trim()
      ),
      strokeWidth: STROKE_WIDTH,
      dentDepth: cellDentDepth,
      dentRadiusFraction: cellDentRadiusFraction,
      dentShading: cellDentShading,
      glowHeight: cellGlowHeightFraction * CELL_SIZE,
      glowLeanTangent: Math.tan(MathUtils.degToRad(cellGlowLeanDegrees)),
      waveStepDurationMilliseconds: cellWaveStepDurationMilliseconds,
      waveFadeDurationMilliseconds: cellWaveFadeDurationMilliseconds,
      waveFillFadeDurationMilliseconds,
      waveReachCellCount: cellWaveReachCellCount
    });

    this.fillMaterial = new BackgroundFillMaterial({
      planeNodes: this.planeNodes,
      previousFillState: this.fillStateSourceTarget.texture,
      cellFillDurationMilliseconds,
      cellFadeDurationMilliseconds
    });
    this.fillQuad = new QuadMesh(this.fillMaterial);

    this.waveLifetimeMilliseconds = Math.max(
      cellWaveReachCellCount * cellWaveStepDurationMilliseconds + cellWaveFadeDurationMilliseconds,
      cellWaveStepDurationMilliseconds + waveFillFadeDurationMilliseconds
    );

    this.targetTiltMotionValue = motionValue(initialState.tilt);
    this.springTiltMotionValue = springValue(this.targetTiltMotionValue, {
      stiffness: TILT_SPRING_STIFFNESS,
      damping: TILT_SPRING_DAMPING,
      mass: TILT_SPRING_MASS
    });
    this.targetLineReductionMotionValue = motionValue(initialState.lineReduction);
    this.springLineReductionMotionValue = springValue(
      this.targetLineReductionMotionValue,
      PAGE_APPEARANCE_SPRING_OPTIONS
    );
    this.targetFillBrightnessMotionValue = motionValue(initialState.fillBrightness);
    this.springFillBrightnessMotionValue = springValue(
      this.targetFillBrightnessMotionValue,
      PAGE_APPEARANCE_SPRING_OPTIONS
    );

    this.getChargeLevel = interpolate(
      [NO_PRESS_DURATION_MILLISECONDS, cellChargeDurationMilliseconds],
      [NO_ENERGY, FULL_ENERGY],
      { ease: CHARGE_EASING }
    );
    this.getDentStrength = interpolate(
      [NO_PRESS_DURATION_MILLISECONDS, cellDentDurationMilliseconds],
      [NO_DENT_STRENGTH, FULL_DENT_STRENGTH],
      { ease: easeOut }
    );

    this.autoMovementDistancePerMillisecond =
      movementStepDurationMilliseconds > 0
        ? CELL_SIZE / movementStepDurationMilliseconds
        : STOPPED_AUTO_MOVEMENT_DISTANCE_PER_MILLISECOND;

    this.timer.connect(ownerDocument);

    this.resizeObserver = new ResizeObserver(this.resizeDebouncer.maybeExecute);
    this.resizeObserver.observe(host, { box: 'border-box' });
    this.resize(this.getCanvasBounds());
    this.observePixelRatioChange();

    const inputListenerOptions: AddEventListenerOptions = {
      passive: true,
      signal: this.disposalController.signal
    };
    defaultView.addEventListener(
      EventName.PointerDown,
      (event: PointerEvent) => {
        this.trackMouseOrPen(event);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.PointerMove,
      (event: PointerEvent) => {
        this.trackMouseOrPen(event);
      },
      inputListenerOptions
    );
    ownerDocument.addEventListener(
      EventName.PointerOut,
      (event: PointerEvent) => {
        if (event.pointerType === PointerType.Touch || event.relatedTarget !== null) {
          return;
        }

        this.isPointerPresent = false;
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.TouchStart,
      (event: TouchEvent) => {
        const startedTouch = event.changedTouches.item(0);
        if (startedTouch === null) {
          return;
        }

        this.activeTouchIdentifier = startedTouch.identifier;
        this.trackPointer(startedTouch);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.TouchMove,
      (event: TouchEvent) => {
        const activeTouch = this.getActiveTouch(event);
        if (activeTouch === undefined) {
          return;
        }

        this.trackPointer(activeTouch);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.TouchEnd,
      (event: TouchEvent) => {
        this.releaseActiveTouch(event);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.TouchCancel,
      (event: TouchEvent) => {
        this.releaseActiveTouch(event);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.PointerDown,
      (event: PointerEvent) => {
        if (!event.isPrimary || event.button !== PRIMARY_POINTER_BUTTON) {
          return;
        }

        this.pressStartTimeStamp = performance.now();
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.PointerUp,
      (event: PointerEvent) => {
        if (!event.isPrimary || this.pressStartTimeStamp === NO_PRESS_START_TIME_STAMP) {
          return;
        }

        const releaseTimeStamp = performance.now();
        const chargeLevel = this.getChargeLevel(releaseTimeStamp - this.pressStartTimeStamp);
        this.pressStartTimeStamp = NO_PRESS_START_TIME_STAMP;
        if (this.reducedMotionMediaQueryList.matches) {
          return;
        }

        const isFlashingAllowed =
          releaseTimeStamp - this.lastFlashingWaveTimeStamp >= MINIMUM_FLASHING_WAVE_INTERVAL_MILLISECONDS;
        const power = isFlashingAllowed ? chargeLevel : Math.min(chargeLevel, MAXIMUM_NON_FLASHING_WAVE_POWER);
        if (power > MAXIMUM_NON_FLASHING_WAVE_POWER) {
          this.lastFlashingWaveTimeStamp = releaseTimeStamp;
        }

        this.waves = this.waves
          .concat({
            pointerPosition: this.getCanvasPosition(event),
            planeState: this.lastRenderedPlaneState,
            power,
            timeStamp: releaseTimeStamp
          })
          .slice(-WAVE_SLOT_COUNT);
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.PointerCancel,
      (event: PointerEvent) => {
        if (!event.isPrimary) {
          return;
        }

        this.pressStartTimeStamp = NO_PRESS_START_TIME_STAMP;
      },
      inputListenerOptions
    );
    defaultView.addEventListener(
      EventName.Blur,
      () => {
        this.pressStartTimeStamp = NO_PRESS_START_TIME_STAMP;
      },
      inputListenerOptions
    );
  }

  public async initialize(): Promise<void> {
    await this.renderer.init();
    if (this.disposalController.signal.aborted) {
      this.disposeRenderer();
      return;
    }

    this.isRendererInitialized = true;
    this.renderer.initRenderTarget(this.fillStateSourceTarget);
    this.renderer.initRenderTarget(this.fillStateDestinationTarget);
    const context = this.renderer.getContext();
    this.isFillStateRenderable =
      !(context instanceof WebGL2RenderingContext) || context.getExtension(FLOAT_COLOR_BUFFER_EXTENSION_NAME) !== null;
    if (!this.isFillStateRenderable) {
      this.errorHandler.handleError(
        new Error(
          `Expected the [${FLOAT_COLOR_BUFFER_EXTENSION_NAME}] WebGL extension to fill grid cells, but the browser does not support it`
        )
      );
    }

    this.gridPass.renderEachGlowScope(this.renderer);
    this.renderer.clear();
  }

  public renderFrame({
    timeStamp,
    tilt,
    autoMovementSpeedFactor,
    contentScrollDistance,
    lineReduction,
    fillBrightness
  }: BackgroundSceneFrame): void {
    const isReducedMotionPreferred = this.reducedMotionMediaQueryList.matches;

    this.targetTiltMotionValue.set(tilt);
    this.targetLineReductionMotionValue.set(lineReduction);
    this.targetFillBrightnessMotionValue.set(fillBrightness);

    this.timer.update(timeStamp);
    const elapsedTimeMilliseconds = this.timer.getDelta() * MILLISECONDS_PER_SECOND;
    this.autoMovementOffset =
      (this.autoMovementOffset +
        elapsedTimeMilliseconds *
          this.autoMovementDistancePerMillisecond *
          (isReducedMotionPreferred ? STOPPED_AUTO_MOVEMENT_SPEED_FACTOR : autoMovementSpeedFactor)) %
      FILL_STATE_REPEAT_DISTANCE;
    const gridDistance = MathUtils.euclideanModulo(
      this.autoMovementOffset - contentScrollDistance,
      FILL_STATE_REPEAT_DISTANCE
    );
    const isPointerPresent =
      this.isPointerPresent && timeStamp - elapsedTimeMilliseconds < this.pointerReleaseTimeStamp;
    const isPressed = this.pressStartTimeStamp !== NO_PRESS_START_TIME_STAMP;
    const pressDurationMilliseconds = isPressed ? timeStamp - this.pressStartTimeStamp : NO_PRESS_DURATION_MILLISECONDS;
    const chargeLevel = this.getChargeLevel(pressDurationMilliseconds);

    this.targetDentStrengthMotionValue.set(this.getDentStrength(pressDurationMilliseconds));
    if (isPressed && isPointerPresent) {
      this.dentCenter.copy(this.pointerPosition);
    }
    this.waves = this.waves.filter(
      (wave: BackgroundWave) => timeStamp - wave.timeStamp < this.waveLifetimeMilliseconds
    );

    const planeState: BackgroundPlaneState = {
      tilt: isReducedMotionPreferred ? tilt : this.springTiltMotionValue.get(),
      gridOffset: gridDistance % CELL_SIZE,
      rowShift: Math.floor(gridDistance / CELL_SIZE)
    };

    this.planeNodes.setFrameState({
      ...planeState,
      isPointerPresent,
      pointerPosition: this.pointerPosition
    });
    this.gridPass.setFrameState({
      fillState: this.fillStateDestinationTarget.texture,
      dentCenter: this.dentCenter,
      dentStrength: isReducedMotionPreferred ? NO_DENT_STRENGTH : this.springDentStrengthMotionValue.get(),
      timeStamp,
      chargeLevel,
      chargeHeightLevel: isReducedMotionPreferred ? FULL_ENERGY : chargeLevel,
      waves: this.waves,
      lineReduction: this.springLineReductionMotionValue.get(),
      fillBrightness: this.springFillBrightnessMotionValue.get()
    });
    this.fillMaterial.setFrameState({
      elapsedTimeMilliseconds,
      previousFillState: this.fillStateSourceTarget.texture,
      isPressed,
      previousPointerPosition: this.previousPointerPosition,
      isPreviousPointerPresent: this.isPreviousPointerPresent,
      previousPlaneState: this.lastRenderedPlaneState
    });

    if (this.isFillStateRenderable) {
      this.renderer.setRenderTarget(this.fillStateDestinationTarget);
      this.fillQuad.render(this.renderer);
    }
    this.renderer.setRenderTarget(null);
    this.gridPass.render(this.renderer);

    [this.fillStateSourceTarget, this.fillStateDestinationTarget] = [
      this.fillStateDestinationTarget,
      this.fillStateSourceTarget
    ];
    this.previousPointerPosition.copy(this.pointerPosition);
    this.isPreviousPointerPresent = isPointerPresent;
    this.lastRenderedPlaneState = planeState;
  }

  public dispose(): void {
    this.disposalController.abort();
    this.resizeObserver.disconnect();
    this.resizeDebouncer.cancel();
    this.timer.dispose();
    this.springTiltMotionValue.destroy();
    this.targetTiltMotionValue.destroy();
    this.springLineReductionMotionValue.destroy();
    this.targetLineReductionMotionValue.destroy();
    this.springFillBrightnessMotionValue.destroy();
    this.targetFillBrightnessMotionValue.destroy();
    this.springDentStrengthMotionValue.destroy();
    this.targetDentStrengthMotionValue.destroy();
    this.fillMaterial.dispose();
    this.fillStateSourceTarget.dispose();
    this.fillStateDestinationTarget.dispose();
    this.gridPass.dispose();
    if (!this.isRendererInitialized) {
      return;
    }

    this.disposeRenderer();
  }

  private disposeRenderer(): void {
    this.renderer.dispose().catch((error: unknown) => {
      this.errorHandler.handleError(error);
    });
  }

  private resize(size: RectSize): void {
    this.applyPixelRatio(size);
    this.renderer.setSize(size.width, size.height);
    this.planeNodes.setSize(size);
  }

  private applyPixelRatio({ width, height }: RectSize): void {
    this.renderer.setPixelRatio(
      Math.min(
        getDefaultView(this.ownerDocument).devicePixelRatio,
        DEFAULT_MAXIMUM_TEXTURE_DIMENSION / Math.max(width, height)
      )
    );
  }

  private observePixelRatioChange(): void {
    const defaultView = getDefaultView(this.ownerDocument);
    defaultView.matchMedia(`(resolution: ${defaultView.devicePixelRatio}dppx)`).addEventListener(
      EventName.Change,
      () => {
        this.applyPixelRatio(this.getCanvasBounds());
        this.observePixelRatioChange();
      },
      { once: true, signal: this.disposalController.signal }
    );
  }

  private getCanvasBounds(): DOMRect {
    return this.renderer.domElement.getBoundingClientRect();
  }

  private getCanvasPosition(clientPoint: ClientPoint): Vector2 {
    const canvasBounds = this.getCanvasBounds();
    return new Vector2(clientPoint.clientX - canvasBounds.left, canvasBounds.bottom - clientPoint.clientY);
  }

  private trackMouseOrPen(event: PointerEvent): void {
    if (event.pointerType === PointerType.Touch) {
      return;
    }

    this.trackPointer(event);
  }

  private trackPointer(clientPoint: ClientPoint): void {
    this.pointerPosition.copy(this.getCanvasPosition(clientPoint));
    this.isPointerPresent = true;
    this.pointerReleaseTimeStamp = NO_POINTER_RELEASE_TIME_STAMP;
  }

  private getActiveTouch(event: TouchEvent): Touch | undefined {
    return Array.from(event.changedTouches).find((touch: Touch) => touch.identifier === this.activeTouchIdentifier);
  }

  private releaseActiveTouch(event: TouchEvent): void {
    if (this.getActiveTouch(event) === undefined) {
      return;
    }

    this.pointerReleaseTimeStamp = performance.now();
  }
}
