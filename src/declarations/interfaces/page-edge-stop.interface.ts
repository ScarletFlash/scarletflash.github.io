import { type PageDirection } from '../enums/page-direction.enum';

export interface PageEdgeStop {
  readonly direction: PageDirection;
  readonly velocityPixelsPerMillisecond: number;
}
