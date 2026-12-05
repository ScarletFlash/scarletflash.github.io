import { getDefaultView } from './get-default-view.utility';

const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';

export function getReducedMotionMediaQueryList(document: Document): MediaQueryList {
  return getDefaultView(document).matchMedia(REDUCED_MOTION_MEDIA_QUERY);
}
