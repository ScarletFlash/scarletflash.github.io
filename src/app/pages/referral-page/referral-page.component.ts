import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { type } from 'arktype';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../declarations/constants/referral-card-by-referral';
import { RouteParameter } from '../../../declarations/enums/route-parameter.enum';
import { validateReferral } from '../../../declarations/validators/validate-referral.validator';

const validateActivatedRoute = type.instanceOf(ActivatedRoute);

@Component({
  selector: 'app-referral-page',
  templateUrl: './referral-page.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block min-h-svh'
  }
})
export class ReferralPageComponent {
  private readonly productParameterMap = toSignal(
    validateActivatedRoute.assert(inject(ActivatedRoute).firstChild).paramMap,
    { requireSync: true }
  );

  protected readonly referralCard = computed(() =>
    REFERRAL_CARD_BY_REFERRAL.get(validateReferral.assert(this.productParameterMap().get(RouteParameter.Product)))
  );
}
