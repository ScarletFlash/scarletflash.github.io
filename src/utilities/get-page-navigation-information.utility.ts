import { type } from 'arktype';
import { PageDirection } from '../declarations/enums/page-direction.enum';
import { type PageNavigationInformation } from '../declarations/interfaces/page-navigation-information.interface';

const validatePageNavigationInformation = type.declare<PageNavigationInformation>().type({
  direction: type.enumerated(PageDirection.Previous, PageDirection.Next),
  velocityPixelsPerMillisecond: 'number | null',
  isGestureDriven: 'boolean'
});

export function getPageNavigationInformation(navigationInformation: unknown): PageNavigationInformation | null {
  if (navigationInformation === undefined) {
    return null;
  }

  return validatePageNavigationInformation.assert(navigationInformation);
}
