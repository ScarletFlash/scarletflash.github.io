import { type AnimationPlaybackControls } from 'motion';
import { type PageSlidePlayback } from './page-slide-playback.interface';

export interface PageSlideItemPreparation {
  readonly elements: readonly Element[];
  readonly play: (playback: PageSlidePlayback) => readonly AnimationPlaybackControls[];
}
