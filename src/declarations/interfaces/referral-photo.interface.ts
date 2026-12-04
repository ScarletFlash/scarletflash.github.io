import { type ColorScheme } from '../enums/color-scheme.enum';

export interface ReferralPhoto {
  readonly description: string;
  readonly width: number;
  readonly srcByColorScheme: Readonly<Record<ColorScheme, string>>;
}
