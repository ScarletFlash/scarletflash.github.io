import { type PageSlideItemPreparation } from './page-slide-item-preparation.interface';

export interface PageSlideExitParticipant {
  readonly prepareExit: () => PageSlideItemPreparation;
}
