import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  DOCUMENT,
  ViewEncapsulation,
  computed,
  inject,
  input,
  viewChild,
  type ElementRef
} from '@angular/core';
import { type ContactButton } from '../../../declarations/interfaces/contact-button.interface';
import { type DataComponent } from '../../../declarations/types/data-component.type';
import { getDefaultView } from '../../../utilities/get-default-view.utility';
import { PageSlideLayerDirective } from '../../directives/page-slide-layer/page-slide-layer.directive';

const EMAIL_PROTOCOL = 'mailto:';

@Component({
  selector: 'app-contact-button',
  imports: [NgOptimizedImage, PageSlideLayerDirective],
  templateUrl: './contact-button.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'contents'
  }
})
export class ContactButtonComponent implements DataComponent<ContactButton> {
  public readonly iconSrc = input.required<string>();
  public readonly href = input.required<string>();
  public readonly title = input.required<string>();

  protected readonly isEmailLink = computed(() => this.href().startsWith(EMAIL_PROTOCOL));

  private readonly face = viewChild.required<ElementRef<HTMLElement>>('face');

  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  private readonly document = inject(DOCUMENT);

  public observeNaturalWidth(resizeObserver: ResizeObserver): void {
    resizeObserver.observe(this.content().nativeElement);
  }

  public getNaturalWidth(): number {
    const faceElement = this.face().nativeElement;

    return (
      Number.parseFloat(getDefaultView(this.document).getComputedStyle(this.content().nativeElement).width) +
      faceElement.offsetWidth -
      faceElement.clientWidth
    );
  }
}
