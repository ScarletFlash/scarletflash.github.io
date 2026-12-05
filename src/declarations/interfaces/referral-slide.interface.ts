import { type ColorScheme } from '../enums/color-scheme.enum';

export interface ReferralSlide {
  readonly description: string;
  readonly width: number;
  readonly srcByColorScheme: Readonly<Record<ColorScheme, string>>;
}
