import { type BackgroundGrid } from '../enums/background-grid.enum';
import { type BackgroundMotion } from '../enums/background-motion.enum';

export interface PageBackground {
  readonly motion: BackgroundMotion;
  readonly grid: BackgroundGrid;
}
