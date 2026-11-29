import { Component, ViewEncapsulation } from '@angular/core';
import { ReferralsListComponent } from './components/referrals-list/referrals-list.component';

@Component({
  selector: 'app-referral-page',
  imports: [ReferralsListComponent],
  templateUrl: './referral-page.component.html',
  encapsulation: ViewEncapsulation.None
})
export class ReferralPageComponent {}
