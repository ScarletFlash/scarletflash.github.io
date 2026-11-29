import { type Routes } from '@angular/router';
import { BackgroundMotion } from '../../../declarations/enums/background-motion.enum';
import { RouteDataKey } from '../../../declarations/enums/route-data-key.enum';
import type * as ContactsPageComponentModule from '../contacts-page/contacts-page.component';
import type * as FirstScreenPageComponentModule from '../first-screen-page/first-screen-page.component';
import type * as ReferralPageComponentModule from '../referral-page/referral-page.component';
import { HomeComponent } from './home.component';

// import type * as BimeisterPageComponentModule from '../bimeister-page/bimeister-page.component';
// import type * as SibePageComponentModule from '../sibe-page/sibe-page.component';

export const homeRoutes: Routes = [
  {
    path: '',
    component: HomeComponent,
    data: { [RouteDataKey.IsPageSequence]: true },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('../first-screen-page/first-screen-page.component').then(
            ({ FirstScreenPageComponent }: typeof FirstScreenPageComponentModule) => FirstScreenPageComponent
          ),
        data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Opening }
      },
      // {
      //   path: 'experience/sibe',
      //   title: 'Sibe',
      //   loadComponent: () =>
      //     import('../sibe-page/sibe-page.component').then(
      //       ({ SibePageComponent }: typeof SibePageComponentModule) => SibePageComponent
      //     ),
      //   data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Content }
      // },
      // {
      //   path: 'experience/bimeister',
      //   title: 'Bimeister',
      //   loadComponent: () =>
      //     import('../bimeister-page/bimeister-page.component').then(
      //       ({ BimeisterPageComponent }: typeof BimeisterPageComponentModule) => BimeisterPageComponent
      //     ),
      //   data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Content }
      // },
      {
        path: 'referral',
        title: 'Referral',
        loadComponent: () =>
          import('../referral-page/referral-page.component').then(
            ({ ReferralPageComponent }: typeof ReferralPageComponentModule) => ReferralPageComponent
          ),
        data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Content }
      },
      {
        path: 'contacts',
        title: 'Contacts',
        loadComponent: () =>
          import('../contacts-page/contacts-page.component').then(
            ({ ContactsPageComponent }: typeof ContactsPageComponentModule) => ContactsPageComponent
          ),
        data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Closing }
      }
    ]
  }
];
