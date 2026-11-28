import { NgOptimizedImage } from '@angular/common';
import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import { type ContactButton } from '../../../../../declarations/interfaces/contact-button.interface';
import { type DataComponent } from '../../../../../declarations/types/data-component.type';

const EMAIL_PROTOCOL = 'mailto:';

@Component({
  selector: 'app-contact-button',
  imports: [NgOptimizedImage],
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
}
