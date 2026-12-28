import type { IconName } from '../ui/Icon';

type MsaLink = { icon: IconName; label: string; detail: string; url: string };

/**
 * Purdue's Muslim Student Association, from its website and the Linktree its Instagram points to
 * (December 2026; linktr.ee/purduemsa, without the 23, is an old one). Only what lasts is listed.
 * Anything for one event or term is behind the last link, so it never goes stale here.
 */
export const MSA_LINKS: MsaLink[] = [
  { icon: 'globe', label: 'Website', detail: 'purduemsa.com', url: 'https://www.purduemsa.com/' },
  {
    icon: 'camera',
    label: 'Instagram',
    detail: '@purduemsa',
    url: 'https://www.instagram.com/purduemsa/',
  },
  {
    icon: 'calendar',
    label: 'Events',
    detail: 'What is coming up',
    url: 'https://www.purduemsa.com/events',
  },
  {
    icon: 'chat',
    label: 'Join the WhatsApp group',
    detail: 'Ask to join. The MSA approves each request',
    url: 'https://forms.gle/Q4UhyEjFyGatuZ8o8',
  },
  {
    icon: 'home',
    label: 'Find a roommate',
    detail: 'Muslims around Purdue looking for a roommate',
    url: 'https://www.purduemsa.com/roommates',
  },
  {
    icon: 'info',
    label: 'Halal food',
    detail: 'In Purdue\u2019s dining courts today',
    url: 'https://www.purduemsa.com/halal',
  },
  {
    icon: 'volunteer',
    label: 'Drive for MSA trips',
    detail: 'Offer rides to events',
    url: 'https://docs.google.com/forms/d/e/1FAIpQLSe1sY5OoHd6ySX37C6GUi8oCdZQvU1an8jcEkoobj2mS4CgTw/viewform',
  },
  {
    icon: 'mail',
    label: 'Email',
    detail: 'msapurdue@gmail.com',
    url: 'mailto:msapurdue@gmail.com',
  },
  {
    icon: 'external',
    label: 'All MSA links',
    detail: 'Current sign-ups, dues and more',
    url: 'https://linktr.ee/purduemsa23',
  },
];
