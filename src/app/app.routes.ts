import { type Routes } from '@angular/router';
import type * as HomeRoutesModule from './pages/home/home.routes';
import type * as ReferralPageComponentModule from './pages/referral-page/referral-page.component';

export const routes: Routes = [
  {
    path: 'referral',
    title: 'Referral',
    loadComponent: () =>
      import('./pages/referral-page/referral-page.component').then(
        ({ ReferralPageComponent }: typeof ReferralPageComponentModule) => ReferralPageComponent
      )
  },
  {
    path: '',
    loadChildren: () => import('./pages/home/home.routes').then(({ homeRoutes }: typeof HomeRoutesModule) => homeRoutes)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
