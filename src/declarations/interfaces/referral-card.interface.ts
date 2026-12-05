import { type ReferralSlide } from './referral-slide.interface';

export interface ReferralCard {
  readonly name: string;
  readonly description: string;
  readonly iconSrc: string;
  readonly href: string;
  readonly linkTitle: string;
  readonly slides: readonly ReferralSlide[];
}
