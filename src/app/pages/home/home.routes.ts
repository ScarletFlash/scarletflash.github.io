import { inject } from '@angular/core';
import { Router, type Route, type Routes, type UrlSegment } from '@angular/router';
import { EMPTY_ROUTE_PATH } from '../../../declarations/constants/empty-route-path';
import { FIRST_REFERRAL_INDEX } from '../../../declarations/constants/first-referral-index';
import { LAST_REFERRAL_INDEX } from '../../../declarations/constants/last-referral-index';
import { PRODUCT_ROUTE_PATH_SEGMENT } from '../../../declarations/constants/product-route-path-segment';
import { REFERRALS } from '../../../declarations/constants/referrals';
import { BackgroundFill } from '../../../declarations/enums/background-fill.enum';
import { BackgroundGrid } from '../../../declarations/enums/background-grid.enum';
import { BackgroundMotion } from '../../../declarations/enums/background-motion.enum';
import { PageDirection } from '../../../declarations/enums/page-direction.enum';
import { PageEdge } from '../../../declarations/enums/page-edge.enum';
import { PagePath } from '../../../declarations/enums/page-path.enum';
import { type Referral } from '../../../declarations/enums/referral.enum';
import { RouteDataKey } from '../../../declarations/enums/route-data-key.enum';
import { type PageBackground } from '../../../declarations/interfaces/page-background.interface';
import { validateReferral } from '../../../declarations/validators/validate-referral.validator';
import { getPageNavigationInformation } from '../../../utilities/get-page-navigation-information.utility';
import type * as ContactsPageComponentModule from '../contacts-page/contacts-page.component';
import type * as FirstScreenPageComponentModule from '../first-screen-page/first-screen-page.component';
import type * as ReferralPageComponentModule from '../referral-page/referral-page.component';
import { HomeComponent } from './home.component';

const PRODUCT_SEGMENT_INDEX = 0;

// import type * as BimeisterPageComponentModule from '../bimeister-page/bimeister-page.component';
// import type * as SibePageComponentModule from '../sibe-page/sibe-page.component';

export const homeRoutes: Routes = [
  {
    path: EMPTY_ROUTE_PATH,
    component: HomeComponent,
    data: { [RouteDataKey.IsPageSequence]: true },
    children: [
      {
        path: PagePath.FirstScreen,
        loadComponent: () =>
          import('../first-screen-page/first-screen-page.component').then(
            ({ FirstScreenPageComponent }: typeof FirstScreenPageComponentModule) => FirstScreenPageComponent
          ),
        data: {
          [RouteDataKey.Background]: {
            motion: BackgroundMotion.Opening,
            grid: BackgroundGrid.Lines,
            fill: BackgroundFill.Full
          } satisfies PageBackground,
          [RouteDataKey.RestingEdge]: PageEdge.Start
        }
      },
      // {
      //   path: 'experience/sibe',
      //   title: 'Sibe',
      //   loadComponent: () =>
      //     import('../sibe-page/sibe-page.component').then(
      //       ({ SibePageComponent }: typeof SibePageComponentModule) => SibePageComponent
      //     ),
      //   data: {
      //     [RouteDataKey.Background]: { motion: BackgroundMotion.Content, grid: BackgroundGrid.Crossings, fill: BackgroundFill.Dimmed } satisfies PageBackground,
      //     [RouteDataKey.RestingEdge]: PageEdge.Start
      //   }
      // },
      // {
      //   path: 'experience/bimeister',
      //   title: 'Bimeister',
      //   loadComponent: () =>
      //     import('../bimeister-page/bimeister-page.component').then(
      //       ({ BimeisterPageComponent }: typeof BimeisterPageComponentModule) => BimeisterPageComponent
      //     ),
      //   data: {
      //     [RouteDataKey.Background]: { motion: BackgroundMotion.Content, grid: BackgroundGrid.Crossings, fill: BackgroundFill.Dimmed } satisfies PageBackground,
      //     [RouteDataKey.RestingEdge]: PageEdge.Start
      //   }
      // },
      {
        path: PagePath.Referral,
        title: 'Referral',
        loadComponent: () =>
          import('../referral-page/referral-page.component').then(
            ({ ReferralPageComponent }: typeof ReferralPageComponentModule) => ReferralPageComponent
          ),
        data: {
          [RouteDataKey.Background]: {
            motion: BackgroundMotion.Content,
            grid: BackgroundGrid.Crossings,
            fill: BackgroundFill.Dimmed
          } satisfies PageBackground,
          [RouteDataKey.RestingEdge]: PageEdge.Start
        },
        children: [
          {
            path: EMPTY_ROUTE_PATH,
            pathMatch: 'full',
            redirectTo: (): Referral => {
              const navigationInformation = getPageNavigationInformation(
                inject(Router).currentNavigation()?.extras.info
              );

              return validateReferral.assert(
                REFERRALS.at(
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
        data: {
          [RouteDataKey.Background]: {
            motion: BackgroundMotion.Closing,
            grid: BackgroundGrid.Lines,
            fill: BackgroundFill.Full
          } satisfies PageBackground,
          [RouteDataKey.RestingEdge]: PageEdge.End
        }
      }
    ]
  }
];
