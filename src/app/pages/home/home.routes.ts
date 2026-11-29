import { inject } from '@angular/core';
import { Router, type Route, type Routes, type UrlSegment } from '@angular/router';
import { PRODUCT_ROUTE_PATH_SEGMENT } from '../../../declarations/constants/product-route-path-segment';
import { REFERRAL_CARD_BY_REFERRAL } from '../../../declarations/constants/referral-card-by-referral';
import { BackgroundMotion } from '../../../declarations/enums/background-motion.enum';
import { PageDirection } from '../../../declarations/enums/page-direction.enum';
import { PagePath } from '../../../declarations/enums/page-path.enum';
import { type Referral } from '../../../declarations/enums/referral.enum';
import { RouteDataKey } from '../../../declarations/enums/route-data-key.enum';
import { validateReferral } from '../../../declarations/validators/validate-referral.validator';
import { getPageNavigationInformation } from '../../../utilities/get-page-navigation-information.utility';
import type * as ContactsPageComponentModule from '../contacts-page/contacts-page.component';
import type * as FirstScreenPageComponentModule from '../first-screen-page/first-screen-page.component';
import type * as ReferralPageComponentModule from '../referral-page/referral-page.component';
import { HomeComponent } from './home.component';

const FIRST_REFERRAL_INDEX = 0;
const LAST_REFERRAL_INDEX = -1;
const PRODUCT_SEGMENT_INDEX = 0;

// import type * as BimeisterPageComponentModule from '../bimeister-page/bimeister-page.component';
// import type * as SibePageComponentModule from '../sibe-page/sibe-page.component';

export const homeRoutes: Routes = [
  {
    path: '',
    component: HomeComponent,
    data: { [RouteDataKey.IsPageSequence]: true },
    children: [
      {
        path: PagePath.FirstScreen,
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
        path: PagePath.Referral,
        title: 'Referral',
        loadComponent: () =>
          import('../referral-page/referral-page.component').then(
            ({ ReferralPageComponent }: typeof ReferralPageComponentModule) => ReferralPageComponent
          ),
        data: { [RouteDataKey.BackgroundMotion]: BackgroundMotion.Static },
        children: [
          {
            path: '',
            pathMatch: 'full',
            redirectTo: (): Referral => {
              const navigationInformation = getPageNavigationInformation(
                inject(Router).currentNavigation()?.extras.info
              );

              return validateReferral.assert(
                Array.from(REFERRAL_CARD_BY_REFERRAL.keys()).at(
                  navigationInformation?.direction === PageDirection.Previous
                    ? LAST_REFERRAL_INDEX
                    : FIRST_REFERRAL_INDEX
                )
              );
            }
          },
          {
            path: PRODUCT_ROUTE_PATH_SEGMENT,
            canMatch: [
              (_route: Route, segments: UrlSegment[]): boolean =>
                validateReferral.allows(segments.at(PRODUCT_SEGMENT_INDEX)?.path)
            ],
            children: []
          }
        ]
      },
      {
        path: PagePath.Contacts,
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
