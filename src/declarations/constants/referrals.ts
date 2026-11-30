import { type Referral } from '../enums/referral.enum';
import { REFERRAL_CARD_BY_REFERRAL } from './referral-card-by-referral';

export const REFERRALS: readonly Referral[] = Array.from(REFERRAL_CARD_BY_REFERRAL.keys());
