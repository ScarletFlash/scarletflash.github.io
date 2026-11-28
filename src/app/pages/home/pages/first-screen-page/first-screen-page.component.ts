import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { ROUTER_OUTLET_DATA } from '@angular/router';
import { Contact } from '../../../../../declarations/enums/contact.enum';
import { type ContactButton } from '../../../../../declarations/interfaces/contact-button.interface';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { ContactsComponent } from '../../components/contacts/contacts.component';
import { CurrentJobButtonComponent } from '../../components/current-job-button/current-job-button.component';
import { TextRouletteComponent } from '../../components/text-roulette/text-roulette.component';
import { CONTACT_BUTTON_BY_CONTACT } from '../../contact-button-by-contact';

const getFirstScreenContactButtons = ([contact, contactButton]: readonly [
  Contact,
  ContactButton
]): readonly ContactButton[] => (contact === Contact.GitHub ? [] : [contactButton]);

@Component({
  selector: 'app-first-screen-page',
  imports: [AvatarComponent, TextRouletteComponent, CurrentJobButtonComponent, ContactsComponent],
  templateUrl: './first-screen-page.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class FirstScreenPageComponent {
  private readonly routerOutletData = inject(ROUTER_OUTLET_DATA);

  protected readonly contactButtons = Array.from(CONTACT_BUTTON_BY_CONTACT).flatMap(getFirstScreenContactButtons);

  protected readonly isFirstScreenAligned = computed(() => {
    const firstScreenAlignment = this.routerOutletData();
    if (typeof firstScreenAlignment !== 'boolean') {
      throw new Error(
        `Expected the first screen outlet data to be the alignment flag, but got [${String(firstScreenAlignment)}]`
      );
    }

    return firstScreenAlignment;
  });
}
