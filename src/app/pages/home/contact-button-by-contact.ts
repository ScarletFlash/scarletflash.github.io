import { Contact } from '../../../declarations/enums/contact.enum';
import { type ContactButton } from '../../../declarations/interfaces/contact-button.interface';

export const CONTACT_BUTTON_BY_CONTACT: ReadonlyMap<Contact, ContactButton> = new Map<Contact, ContactButton>([
  [
    Contact.Email,
    {
      title: 'Email',
      iconSrc: '/icons/mail.svg',
      href: 'mailto:f@usakov.dev'
    }
  ],
  [
    Contact.LinkedIn,
    {
      title: 'LinkedIn',
      iconSrc: '/icons/linkedin.svg',
      href: 'https://linkedin.com/in/usakov/'
    }
  ],
  [
    Contact.GitHub,
    {
      title: 'GitHub',
      iconSrc: '/icons/github.svg',
      href: 'https://github.com/ScarletFlash'
    }
  ],
  [
    Contact.Instagram,
    {
      title: 'Instagram',
      iconSrc: '/icons/instagram.svg',
      href: 'https://instagram.com/f.usakov/'
    }
  ]
]);
