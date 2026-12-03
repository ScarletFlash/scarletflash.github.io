import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  HostAttributeToken,
  PLATFORM_ID,
  Renderer2,
  ViewEncapsulation,
  afterEveryRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
  type ElementRef
} from '@angular/core';
import { debounce } from '@tanstack/pacer';
import { EventName } from '../../../../../declarations/enums/event-name.enum';
import { getDefaultView } from '../../../../../utilities/get-default-view.utility';
import { TextRouletteAnimatedItemComponent } from '../text-roulette-animated-item/text-roulette-animated-item.component';

const SELECTION_DEBOUNCE_TIME_MILLISECONDS = 100;
const SWAP_FREQUENCY_ATTRIBUTE_NAME = 'swap-frequency';
const EMPTY_TEXT = '';

interface GetSanitizedIndexParameters {
  sourceLength: number;
  rawIndex: number;
}

interface TextRouletteItem {
  readonly id: number;
  readonly text: string;
}

@Component({
  selector: 'app-text-roulette',
  templateUrl: './text-roulette.component.html',
  encapsulation: ViewEncapsulation.None,
  imports: [TextRouletteAnimatedItemComponent]
})
export class TextRouletteComponent {
  private valueUpdateIntervalIdentifier = NaN;

  private rotationCount = 0;

  public readonly values = input.required<string[]>();

  private readonly currentValueIndex = signal(0);

  public readonly nextValue = computed(() => {
    const values = this.values();
    const index = TextRouletteComponent.getSanitizedIndex({
      sourceLength: values.length,
      rawIndex: this.currentValueIndex()
    });

    return values.at(index) ?? EMPTY_TEXT;
  });

  private readonly dynamicValuesContainer = viewChild.required<ElementRef<HTMLElement>>('dynamicValuesContainer');

  protected readonly currentItem = signal<TextRouletteItem[]>([]);

  private readonly isSelectionTarget = signal(false);

  private readonly renderer = inject(Renderer2);

  private readonly document = inject(DOCUMENT);

  private readonly debouncedSelectionEventHandler = debounce(
    () => {
      const currentSelection = getDefaultView(this.document).getSelection();
      if (currentSelection === null || currentSelection.toString() === EMPTY_TEXT) {
        this.isSelectionTarget.set(false);
        return;
      }

      const dynamicValuesContainer = this.dynamicValuesContainer();

      const isContainerSelected = Array.from({ length: currentSelection.rangeCount }, (_: unknown, index: number) =>
        currentSelection.getRangeAt(index)
      ).some((range: Range) => range.intersectsNode(dynamicValuesContainer.nativeElement));

      this.isSelectionTarget.set(isContainerSelected);
    },
    { wait: SELECTION_DEBOUNCE_TIME_MILLISECONDS }
  );

  constructor() {
    const rawSwapFrequencyMilliseconds = inject(new HostAttributeToken(SWAP_FREQUENCY_ATTRIBUTE_NAME));

    const swapFrequencyMilliseconds = Number(rawSwapFrequencyMilliseconds);
    if (!Number.isInteger(swapFrequencyMilliseconds) || swapFrequencyMilliseconds <= 0) {
      throw new Error(
        `Expected ${SWAP_FREQUENCY_ATTRIBUTE_NAME} to be a positive integer, but got [${rawSwapFrequencyMilliseconds}]`
      );
    }

    const platformIdentifier: object = inject(PLATFORM_ID);
    const destroyRef = inject(DestroyRef);

    const isInitialized = signal(false);

    afterEveryRender(() => {
      if (!isPlatformBrowser(platformIdentifier) || isInitialized()) {
        return;
      }
      isInitialized.set(true);

      const defaultView = getDefaultView(this.document);
      const unlistenFromSelectionChanges = this.renderer.listen(
        this.document,
        EventName.SelectionChange,
        this.debouncedSelectionEventHandler
      );

      this.rotateValues();
      this.valueUpdateIntervalIdentifier = defaultView.setInterval(() => {
        this.rotateValues();
      }, swapFrequencyMilliseconds);

      destroyRef.onDestroy(() => {
        unlistenFromSelectionChanges();
        if (Number.isNaN(this.valueUpdateIntervalIdentifier)) {
          return;
        }

        defaultView.clearInterval(this.valueUpdateIntervalIdentifier);
        this.valueUpdateIntervalIdentifier = NaN;
      });
    });
  }

  private rotateValues(): void {
    const isSelectionTarget = this.isSelectionTarget();
    if (isSelectionTarget) {
      return;
    }

    const currentValues = this.values();
    const currentValueIndex = this.currentValueIndex();
    this.currentValueIndex.set(
      TextRouletteComponent.getSanitizedIndex({
        sourceLength: currentValues.length,
        rawIndex: currentValueIndex + 1
      })
    );

    this.rotationCount += 1;
    this.currentItem.set([
      {
        id: this.rotationCount,
        text: this.nextValue()
      }
    ]);
  }

  private static getSanitizedIndex({ sourceLength, rawIndex }: GetSanitizedIndexParameters): number {
    if (!Number.isInteger(rawIndex) || !Number.isInteger(sourceLength)) {
      throw new Error(
        `Expected rawIndex and sourceLength to be integers, but got rawIndex: [${rawIndex}] and sourceLength: [${sourceLength}]`
      );
    }

    if (rawIndex >= sourceLength) {
      return rawIndex % sourceLength;
    }

    if (rawIndex < 0) {
      return sourceLength + rawIndex;
    }

    return rawIndex;
  }
}
