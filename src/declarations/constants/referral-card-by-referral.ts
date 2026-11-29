import { Referral } from '../enums/referral.enum';
import { type ReferralCard } from '../interfaces/referral-card.interface';

export const REFERRAL_CARD_BY_REFERRAL: ReadonlyMap<Referral, ReferralCard> = new Map<Referral, ReferralCard>([
  [
    Referral.Arc,
    {
      name: 'Arc',
      description: 'A Chromium-based browser with AI enhancements and cool built-in tools',
      iconSrc: '/referrals/arc.svg',
      href: 'https://arc.net/gift/dc4d6306',
      linkTitle: 'Get Arc'
    }
  ],
  [
    Referral.Raycast,
    {
      name: 'Raycast',
      description: 'AI-powered replacement for Spotlight with amazing integrations and extensions',
      iconSrc: '/referrals/raycast.svg',
      href: 'https://raycast.com/?via=scarletflash',
      linkTitle: 'Get Raycast'
    }
  ],
  [
    Referral.Warp,
    {
      name: 'Warp',
      description: 'AI-powered terminal with scripts sharing and collaboration features',
      iconSrc: '/referrals/warp.svg',
      href: 'https://app.warp.dev/referral/LQ9NGV',
      linkTitle: 'Get Warp'
    }
  ]
]);
