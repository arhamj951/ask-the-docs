import type { Article } from './lib/search';

export const ORG = 'Harbour Desk, a co-working space';

export const ARTICLES: Article[] = [
  { id: 'hours', title: 'Opening hours and access', body: `Harbour Desk is staffed from 8:00 to 18:00, Monday to Friday. Members on the Resident plan can use their key card to get in at any time, day or night, including weekends.

Flex and Day Pass members can come in during staffed hours only. On public holidays the building is open for Resident members, but the front desk is closed.` },
  { id: 'plans', title: 'Membership plans', body: `There are three plans. A Day Pass costs £25 and gives you a hot desk for one day. Flex costs £180 a month and includes 10 days a month at any free desk. Resident costs £350 a month and gives you your own fixed desk with a lockable drawer.

You can change plans at any time from your account page. Upgrades start straight away; downgrades start on your next billing date.` },
  { id: 'rooms', title: 'Booking meeting rooms', body: `Book meeting rooms in the member app, up to 30 days ahead. Each plan includes free room hours every month: 2 hours on Flex and 8 hours on Resident. Day Pass members can book rooms at £15 an hour.

If you can't make a booking, cancel at least 2 hours before it starts to get the hours back. Late cancellations and no-shows use up the full booking.` },
  { id: 'guests', title: 'Bringing guests', body: `Members can bring up to two guests a day for free. Register guests in the app before they arrive so the front desk can let them in.

Guests must stay with you while they are in the building and can't use a desk on their own. Guests who come back regularly need their own membership.` },
  { id: 'wifi', title: 'Wi-Fi and printing', body: `Connect to the HarbourMembers network with the password shown in the member app. A separate HarbourGuest network is available for visitors.

Every member gets 100 free black-and-white pages of printing a month. Colour printing costs 20p a page and is added to your next invoice.` },
  { id: 'cancel', title: 'Cancelling your membership', body: `To cancel, go to your account page and choose Cancel membership. Flex and Resident plans need one full month's notice, counted from your next billing date.

Return your key card to the front desk on your last day. A lost or unreturned key card is charged at £20.` },
];
