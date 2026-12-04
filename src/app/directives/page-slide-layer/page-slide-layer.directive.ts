import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { PageSlideService } from '../../services/page-slide.service';

@Directive({
  selector: '[appPageSlideLayer]'
})
export class PageSlideLayerDirective {
  constructor() {
    const pageSlideService = inject(PageSlideService);
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;

    pageSlideService.addLayer(element);
    inject(DestroyRef).onDestroy(() => {
      pageSlideService.removeLayer(element);
    });
  }
}
