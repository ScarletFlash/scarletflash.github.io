import { NgTemplateOutlet } from '@angular/common';
import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../../../declarations/constants/referral-card-by-referral';
import { type ReferralCard } from '../../../../../declarations/interfaces/referral-card.interface';
import { ContactButtonComponent } from '../../../../components/contact-button/contact-button.component';
import { GlassSurfaceDirective } from '../../../../directives/glass-surface/glass-surface.directive';

@Component({
  selector: 'app-referral-information',
  imports: [ContactButtonComponent, NgTemplateOutlet],
  templateUrl: './referral-information.component.html',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [GlassSurfaceDirective],
  host: {
    class: 'flex w-fit flex-col items-start gap-6 px-6 py-5'
  }
})
export class ReferralInformationComponent {
  public readonly referralCard = input.required<ReferralCard>();

  protected readonly referralCards = Array.from(REFERRAL_CARD_BY_REFERRAL.values());

  protected readonly shownReferralCards = computed(() => [this.referralCard()]);
}
