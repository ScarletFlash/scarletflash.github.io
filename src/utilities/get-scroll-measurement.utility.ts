import { PAGE_START_SCROLL_POSITION } from '../declarations/constants/page-start-scroll-position';
import { type ScrollMeasurement } from '../declarations/interfaces/scroll-measurement.interface';
import { getDefaultView } from './get-default-view.utility';
import { getScrollingElement } from './get-scrolling-element.utility';

export function getScrollMeasurement(document: Document): ScrollMeasurement {
  const defaultView = getDefaultView(document);

  return {
    scrollPosition: defaultView.scrollY,
    maximumScrollPosition: Math.max(
      getScrollingElement(document).scrollHeight - defaultView.innerHeight,
      PAGE_START_SCROLL_POSITION
    )
  };
}
