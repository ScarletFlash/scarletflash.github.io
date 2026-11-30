import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import { type ReferralCard } from '../../../../../declarations/interfaces/referral-card.interface';
import { ContactButtonComponent } from '../../../../components/contact-button/contact-button.component';

@Component({
  selector: 'app-referral-information',
  imports: [ContactButtonComponent],
  templateUrl: './referral-information.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'flex max-w-md flex-col items-start gap-6'
  }
})
export class ReferralInformationComponent {
  public readonly referralCard = input.required<ReferralCard>();

  protected readonly shownReferralCards = computed(() => [this.referralCard()]);
}
