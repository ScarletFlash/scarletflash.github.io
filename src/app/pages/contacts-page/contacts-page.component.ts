import { Component, ViewEncapsulation } from '@angular/core';
import { CONTACT_BUTTON_BY_CONTACT } from '../../../declarations/constants/contact-button-by-contact';
import { ContactButtonsComponent } from './components/contact-buttons/contact-buttons.component';

@Component({
  selector: 'app-contacts-page',
  imports: [ContactButtonsComponent],
  template: `
    <section class="sticky top-0 flex min-h-svh flex-col justify-center p-16">
      <app-contact-buttons
        class="translate-y-[min(33svh,calc(50svh-50%-(--spacing(16))))]"
        [contacts]="contactButtons"
      />
    </section>

    <section
      class="h-svh"
      aria-hidden="true"
    ></section>
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class ContactsPageComponent {
  protected readonly contactButtons = Array.from(CONTACT_BUTTON_BY_CONTACT.values());
}
