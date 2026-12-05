import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChildren,
  type ElementRef
} from '@angular/core';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../../../declarations/constants/referral-card-by-referral';
import { type ReferralCard } from '../../../../../declarations/interfaces/referral-card.interface';
import { ContactButtonComponent } from '../../../../components/contact-button/contact-button.component';
import { PageSlideLayerDirective } from '../../../../directives/page-slide-layer/page-slide-layer.directive';

@Component({
  selector: 'app-referral-information',
  imports: [ContactButtonComponent, NgTemplateOutlet],
  templateUrl: './referral-information.component.html',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [PageSlideLayerDirective],
  host: {
    class:
      'flex w-fit flex-col items-start gap-6 rounded-sm border border-gray-300/10 bg-gray-300/10 px-6 py-5 backdrop-blur-sm select-text max-md:items-stretch'
  }
})
export class ReferralInformationComponent {
  public readonly referralCard = input.required<ReferralCard>();

  protected readonly referralCards = Array.from(REFERRAL_CARD_BY_REFERRAL.values());

  protected readonly shownReferralCards = computed(() => [this.referralCard()]);

  protected readonly textHeight = signal<number | null>(null);

  private readonly shownTextSections = viewChildren<ElementRef<HTMLElement>>('shownText');

  private readonly resizeObserver = signal<ResizeObserver | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const resizeObserver = new ResizeObserver(() => {
        this.measureTextHeight();
      });
      this.resizeObserver.set(resizeObserver);
      destroyRef.onDestroy(() => {
        resizeObserver.disconnect();
      });
    });

    effect(() => {
      const resizeObserver = this.resizeObserver();
      if (resizeObserver === null) {
        return;
      }

      this.shownTextSections().forEach((shownTextSection: ElementRef<HTMLElement>) => {
        resizeObserver.observe(shownTextSection.nativeElement);
      });
    });
  }

  private measureTextHeight(): void {
    const currentTextSection = this.shownTextSections().at(-1);
    if (currentTextSection === undefined) {
      return;
    }

    this.textHeight.set(currentTextSection.nativeElement.getBoundingClientRect().height);
  }
}
