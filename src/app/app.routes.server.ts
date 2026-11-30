import { RenderMode, type ServerRoute } from '@angular/ssr';
import { PRODUCT_ROUTE_PATH_SEGMENT } from '../declarations/constants/product-route-path-segment';
import { REFERRALS } from '../declarations/constants/referrals';
import { PagePath } from '../declarations/enums/page-path.enum';
import { type Referral } from '../declarations/enums/referral.enum';
import { RouteParameter } from '../declarations/enums/route-parameter.enum';

export const serverRoutes: ServerRoute[] = [
  {
    path: `${PagePath.Referral}/${PRODUCT_ROUTE_PATH_SEGMENT}`,
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () =>
      Promise.resolve(REFERRALS.map((referral: Referral) => ({ [RouteParameter.Product]: referral })))
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
