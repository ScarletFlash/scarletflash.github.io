import { type PageSlideExitPreparation } from './page-slide-exit-preparation.interface';

export interface PageSlideExitParticipant {
  readonly prepareExit: () => PageSlideExitPreparation;
}
