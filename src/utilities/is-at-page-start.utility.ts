import { PAGE_EDGE_TOLERANCE_PIXELS } from '../declarations/constants/page-edge-tolerance-pixels';
import { PAGE_START_SCROLL_POSITION } from '../declarations/constants/page-start-scroll-position';
import { type ScrollMeasurement } from '../declarations/interfaces/scroll-measurement.interface';

export function isAtPageStart({ scrollPosition }: ScrollMeasurement): boolean {
  return scrollPosition <= PAGE_START_SCROLL_POSITION + PAGE_EDGE_TOLERANCE_PIXELS;
}
