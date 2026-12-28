import type { IconName } from '../ui/Icon';

type MsaLink = { icon: IconName; label: string; detail: string; url: string };

/**
 * Purdue's Muslim Student Association, from its own linktr.ee/purduemsa (December 2026). Two links
 * differ on purpose: the Linktree's halal food page is gone, and its calendar only opens for
 * someone signed in to Google, so both go to the MSA's website instead. Its donation link is left
 * out: it opens Purdue's general giving page, not the MSA's fund.
 */
export const MSA_LINKS: MsaLink[] = [
  {
    icon: 'globe',
    label: 'Website',
    detail: 'purduemsa.com',
    url: 'https://www.purduemsa.com/',
  },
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
    label: 'GroupMe',
    detail: 'General group chat',
    url: 'https://groupme.com/join_group/34080601/2HQMN8',
  },
  {
    icon: 'chat',
    label: 'Graduate students',
    detail: 'WhatsApp group',
    url: 'https://chat.whatsapp.com/L8471KLSYpM4OyETP9TBBx',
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
];
