import { PAGE_EDGE_TOLERANCE_PIXELS } from '../declarations/constants/page-edge-tolerance-pixels';
import { type ScrollMeasurement } from '../declarations/interfaces/scroll-measurement.interface';

export function isAtPageEnd({ scrollPosition, maximumScrollPosition }: ScrollMeasurement): boolean {
  return scrollPosition >= maximumScrollPosition - PAGE_EDGE_TOLERANCE_PIXELS;
}
