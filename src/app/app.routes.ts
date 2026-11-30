import { type Routes } from '@angular/router';
import { EMPTY_ROUTE_PATH } from '../declarations/constants/empty-route-path';
import type * as HomeRoutesModule from './pages/home/home.routes';

export const routes: Routes = [
  {
    path: EMPTY_ROUTE_PATH,
    loadChildren: () => import('./pages/home/home.routes').then(({ homeRoutes }: typeof HomeRoutesModule) => homeRoutes)
  },
  {
    path: '**',
    redirectTo: EMPTY_ROUTE_PATH
  }
];
