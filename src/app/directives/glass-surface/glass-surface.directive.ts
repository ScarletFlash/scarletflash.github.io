import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { PageSlideService } from '../../services/page-slide.service';

@Directive({
  selector: '[appGlassSurface]',
  host: {
    class: 'rounded-sm border border-gray-300/10 bg-gray-300/10 backdrop-blur-sm'
  }
})
export class GlassSurfaceDirective {
  constructor() {
    const pageSlideService = inject(PageSlideService);
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;

    pageSlideService.addGlassSurface(element);
    inject(DestroyRef).onDestroy(() => {
      pageSlideService.removeGlassSurface(element);
    });
  }
}
