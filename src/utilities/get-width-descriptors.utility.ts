import { SRCSET_CANDIDATE_SEPARATOR } from '../declarations/constants/srcset-candidate-separator';
import { WIDTH_DESCRIPTOR } from '../declarations/constants/width-descriptor';

export function getWidthDescriptors(widths: readonly number[]): string {
  return widths.map((width: number) => `${width}${WIDTH_DESCRIPTOR}`).join(SRCSET_CANDIDATE_SEPARATOR);
}
