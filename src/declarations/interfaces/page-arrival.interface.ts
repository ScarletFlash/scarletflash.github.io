import { type Route } from '@angular/router';
import { type PageDirection } from '../enums/page-direction.enum';

export interface PageArrival {
  readonly pageRoute: Route;
  readonly direction: PageDirection | null;
  readonly departureScrollDistance: number;
}
