import { type Routes } from '@angular/router';
import type * as HomeRoutesModule from './pages/home/home.routes';

export const routes: Routes = [
  {
    path: '',
    loadChildren: () => import('./pages/home/home.routes').then(({ homeRoutes }: typeof HomeRoutesModule) => homeRoutes)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
