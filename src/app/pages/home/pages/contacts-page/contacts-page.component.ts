import { Component, ViewEncapsulation } from '@angular/core';
import { ContactButtonsComponent } from '../../components/contact-buttons/contact-buttons.component';
import { CONTACT_BUTTON_BY_CONTACT } from '../../contact-button-by-contact';

@Component({
  selector: 'app-contacts-page',
  imports: [ContactButtonsComponent],
  template: `
    <section class="sticky top-0 flex min-h-svh flex-col justify-between border-t border-gray-300 px-5 pb-5">
      <h2 class="py-5">Contacts</h2>

      <app-contact-buttons [contacts]="contactButtons" />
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
