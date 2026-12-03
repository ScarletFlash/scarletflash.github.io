import { type, type Type } from 'arktype';
import { BackgroundFill } from '../enums/background-fill.enum';
import { BackgroundGrid } from '../enums/background-grid.enum';
import { BackgroundMotion } from '../enums/background-motion.enum';
import { type PageBackground } from '../interfaces/page-background.interface';

export const validatePageBackground: Type<PageBackground> = type({
  motion: type.valueOf(BackgroundMotion),
  grid: type.valueOf(BackgroundGrid),
  fill: type.valueOf(BackgroundFill)
});
