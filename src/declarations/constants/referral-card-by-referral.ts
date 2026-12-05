import { ColorScheme } from '../enums/color-scheme.enum';
import { Referral } from '../enums/referral.enum';
import { type ReferralCard } from '../interfaces/referral-card.interface';

export const REFERRAL_CARD_BY_REFERRAL: ReadonlyMap<Referral, ReferralCard> = new Map<Referral, ReferralCard>([
  [
    Referral.Raycast,
    {
      name: 'Raycast',
      description: 'AI-powered replacement for Spotlight with amazing integrations and extensions',
      iconSrc: '/referrals/raycast.svg',
      href: 'https://raycast.com/?via=scarletflash',
      linkTitle: 'Get Raycast',
      slides: [
        {
          description: 'Raycast root search window',
          width: 1600,
          srcByColorScheme: {
            [ColorScheme.Dark]: '/assets/raycast/raycast-mac-root-search-dark.webp',
            [ColorScheme.Light]: '/assets/raycast/raycast-mac-root-search-light.webp'
          }
        },
        {
          description: 'Raycast extension store window',
          width: 1600,
          srcByColorScheme: {
            [ColorScheme.Dark]: '/assets/raycast/raycast-mac-extension-store-dark.webp',
            [ColorScheme.Light]: '/assets/raycast/raycast-mac-extension-store-light.webp'
          }
        },
        {
          description: 'Raycast quick AI window',
          width: 1600,
          srcByColorScheme: {
            [ColorScheme.Dark]: '/assets/raycast/raycast-mac-quick-ai-dark.webp',
            [ColorScheme.Light]: '/assets/raycast/raycast-mac-quick-ai-light.webp'
          }
        }
      ]
    }
  ],
  [
    Referral.Warp,
    {
      name: 'Warp',
      description: 'AI-powered terminal with scripts sharing and collaboration features',
      iconSrc: '/referrals/warp.svg',
      href: 'https://app.warp.dev/referral/LQ9NGV',
      linkTitle: 'Get Warp',
      slides: []
    }
  ],
  [
    Referral.Bevel,
    {
      name: 'Bevel',
      description: 'All-in-one health app tracking sleep, recovery, strain and nutrition from your wearables',
      iconSrc: '/referrals/bevel.svg',
      href: 'https://join.bevel.health/CN1H0K',
      linkTitle: 'Get Bevel',
      slides: []
    }
  ],
  [
    Referral.Runna,
    {
      name: 'Runna',
      description: 'Personalized running coach with training plans from your first 5K to a marathon',
      iconSrc: '/icons/image.svg',
      href: 'https://web.runna.com/redeem?code=RUNNANE05027',
      linkTitle: 'Get Runna',
      slides: []
    }
  ]
]);
