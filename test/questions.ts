/** Questions a visitor might type, with the text the best passage must contain. */
export const QUESTIONS: [question: string, bestPassageHas: string][] = [
  ['Can I get in at the weekend?', 'including weekends'],
  ['Are you open on public holidays?', 'On public holidays'],
  ['How much is colour printing?', 'Colour printing costs'],
  ['How many pages can I print?', '100 free black-and-white pages'],
  ["What's the wifi password?", 'HarbourMembers'],
  ['wifi', 'HarbourMembers'],
  ['Do you have WiFi for visitors?', 'HarbourMembers'],
  ['What happens if I cancel a room booking late?', 'Late cancellations'],
  ['I cancelled a meeting room, do I get my hours back?', 'Late cancellations'],
  ['What if I am late cancelling?', 'Late cancellations'],
  ['How far ahead can I book a meeting room?', 'up to 30 days ahead'],
  ['Can I bring a friend?', 'up to two guests'],
  ['Is registering a guest required?', 'Register guests'],
  ['I lost my key card', 'lost or unreturned key card'],
  ['How do I cancel my membership?', 'choose Cancel membership'],
  ['Any charges for losing a card?', 'charged at £20'],
  ['What does a day pass cost?', 'A Day Pass costs £25'],
  ['Can I upgrade my plan?', 'Upgrades start'],
  ['Is there a charge when I downgrade?', 'downgrades start'],
];
/** Questions the articles say nothing about: search should find nothing, so the AI is never asked. */
export const UNCOVERED = ['Is there parking?', 'What about a gym?', 'Is it too much?', 'How about lunch?', 'Do they allow dogs?'];
