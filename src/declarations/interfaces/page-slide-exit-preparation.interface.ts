import { type AnimationPlaybackControls } from 'motion';
import { type PageSlideExit } from './page-slide-exit.interface';

export interface PageSlideExitPreparation {
  readonly elements: readonly Element[];
  readonly play: (exit: PageSlideExit) => readonly AnimationPlaybackControls[];
}
