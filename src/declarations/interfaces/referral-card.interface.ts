import { type ReferralPhoto } from './referral-photo.interface';

export interface ReferralCard {
  readonly name: string;
  readonly description: string;
  readonly iconSrc: string;
  readonly href: string;
  readonly linkTitle: string;
  readonly photos: readonly ReferralPhoto[];
}
