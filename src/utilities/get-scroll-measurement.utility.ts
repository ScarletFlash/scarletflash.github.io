import { PAGE_START_SCROLL_POSITION } from '../declarations/constants/page-start-scroll-position';
import { type ScrollMeasurement } from '../declarations/interfaces/scroll-measurement.interface';
import { getScrollingElement } from './get-scrolling-element.utility';

export function getScrollMeasurement(): ScrollMeasurement {
  return {
    scrollPosition: window.scrollY,
    maximumScrollPosition: Math.max(getScrollingElement().scrollHeight - window.innerHeight, PAGE_START_SCROLL_POSITION)
  };
}
