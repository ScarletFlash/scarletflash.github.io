import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';
import { type ContactButton } from '../../../../../declarations/interfaces/contact-button.interface';
import { ContactButtonComponent } from '../contact-button/contact-button.component';

@Component({
  selector: 'app-contact-buttons',
  imports: [ContactButtonComponent],
  templateUrl: './contact-buttons.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class ContactButtonsComponent {
  public readonly contacts = input.required<readonly ContactButton[]>();

  protected readonly isRowLayout = signal(true);

  private readonly list = viewChild.required<ElementRef<HTMLUListElement>>('list');

  private readonly componentElementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const listElement = this.list().nativeElement;
      const componentElement = this.componentElementRef.nativeElement;

      const resizeObserver = new ResizeObserver(() => {
        const columnGap = Number.parseFloat(getComputedStyle(listElement).columnGap);
        const requiredRowWidth = Array.from(listElement.children).reduce(
          (width: number, listItemElement: Element) =>
            width + listItemElement.getBoundingClientRect().width + columnGap,
          -columnGap
        );
        this.isRowLayout.set(requiredRowWidth <= componentElement.getBoundingClientRect().width);
      });
      resizeObserver.observe(componentElement);
      resizeObserver.observe(listElement);

      destroyRef.onDestroy(() => {
        resizeObserver.disconnect();
      });
    });
  }
}
