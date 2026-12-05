import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { ROUTER_OUTLET_DATA } from '@angular/router';
import { CONTACT_BUTTON_BY_CONTACT } from '../../../declarations/constants/contact-button-by-contact';
import { Contact } from '../../../declarations/enums/contact.enum';
import { type ContactButton } from '../../../declarations/interfaces/contact-button.interface';
import { PageSlideLayerDirective } from '../../directives/page-slide-layer/page-slide-layer.directive';
import { PageSlideService } from '../../services/page-slide.service';
import { AvatarComponent } from './components/avatar/avatar.component';
import { ContactsComponent } from './components/contacts/contacts.component';
import { CurrentJobButtonComponent } from './components/current-job-button/current-job-button.component';
import { TextRouletteComponent } from './components/text-roulette/text-roulette.component';

@Component({
  selector: 'app-first-screen-page',
  imports: [
    AvatarComponent,
    TextRouletteComponent,
    CurrentJobButtonComponent,
    ContactsComponent,
    PageSlideLayerDirective
  ],
  templateUrl: './first-screen-page.component.html',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block'
  }
})
export class FirstScreenPageComponent {
  private readonly routerOutletData = inject(ROUTER_OUTLET_DATA);

  protected readonly isEntering = inject(PageSlideService).isSliding();

  protected readonly contactButtons = FirstScreenPageComponent.getFirstScreenContactButtons(CONTACT_BUTTON_BY_CONTACT);

  protected readonly isLeaving = computed(() => {
    const outletData = this.routerOutletData();
    if (typeof outletData !== 'boolean') {
      throw new Error(`Expected the first screen outlet data to be the leaving flag, but got [${String(outletData)}]`);
    }

    return outletData;
  });

  private static getFirstScreenContactButtons(
    contactButtonByContact: ReadonlyMap<Contact, ContactButton>
  ): ContactButton[] {
    return Array.from(contactButtonByContact).flatMap(
      ([contact, contactButton]: readonly [Contact, ContactButton]): readonly ContactButton[] =>
        contact === Contact.GitHub ? [] : [contactButton]
    );
  }
}
