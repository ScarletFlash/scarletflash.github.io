import { type PageDirection } from '../declarations/enums/page-direction.enum';
import { getDefaultView } from './get-default-view.utility';

interface GetPageSlideDistanceParameters {
  readonly direction: PageDirection;
  readonly document: Document;
}

export function getPageSlideDistance({ direction, document }: GetPageSlideDistanceParameters): number {
  return direction * getDefaultView(document).innerHeight;
}
