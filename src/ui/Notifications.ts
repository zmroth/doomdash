/** Passive-aggressive DOOMDASH app notification messages.
 *  Written in the voice of a sociopathic startup that treats
 *  the zombie apocalypse as a minor inconvenience. */
export const MESSAGES = {
  speed: [
    'Speed advisory: Our insurance doesn\'t cover you. Never has.',
    'Velocity exceeds recommended parameters. We\'ve noted this.',
    'Going fast! Customers love that. (So do malpractice lawyers.)',
    'Reminder: You signed a waiver. Drive however you want.',
    'Speed alert! At this rate you\'ll finish early. We\'ll find you more work.',
    'Fun fact: Our fastest driver hit 90mph. Once.',
  ],
  idle: [
    'Standing still? The algorithm is watching.',
    'Inactivity detected. Your priority score is adjusting.',
    'Other drivers are completing deliveries right now. Just saying.',
    'Your vehicle is stationary. Customers are refreshing the app.',
    'Idle time reduces your Hustle Score\u2122. Move.',
    'We noticed you stopped. Everything okay? (This affects your rating.)',
  ],
  nearMiss: [
    'Close one! Our liability team is breathing easier.',
    'Obstacle narrowly avoided. Adjusting your Risk Profile\u2122.',
    'Near-miss logged. Your insurance premium remains... unchanged.',
    'Impressive reflexes. We may use this clip in training materials.',
  ],
  zombieNear: [
    'Unusual pedestrian activity in your area. Stay on route.',
    'Hazard detected nearby. DOOMDASH is not responsible.',
    'Heads up: The locals seem restless tonight.',
    'Safety notice: Some pedestrians in your area may be... persistent.',
    'Your safety matters to us. (Replacement drivers are standing by.)',
    'Reminder: Do not engage with pedestrians. Especially the bitey ones.',
  ],
  timerLow: [
    'The customer just checked the app. Again.',
    'Time\'s running out. The customer is typing a 1-star review.',
    'Hurry! This customer has a 12% tip-on-time rate!',
    'Delay detected. Your account is being reviewed. Just kidding. Unless...',
    'The customer says the food better still be warm. Their words.',
  ],
  surge: [
    'SURGE ZONE: High demand! (High mortality area.)',
    'Bonus active! More zombies = more money. Simple economics.',
    'Surge pricing enabled! We raised customer prices 400%. You get an extra $2.',
    'Hot zone! Deliveries here pay premium rates. Good luck out there.',
  ],
  generic: [
    'You\'re in the top 15% of drivers who are currently alive!',
    'Fun fact: You\'ve outlasted 73% of drivers who started this shift.',
    'Tip: Customers can\'t rate you if you deliver too fast to make eye contact.',
    'Every delivery brings you closer to... another delivery.',
    'Your contractor agreement does not cover zombie-related incidents, acts of god, or acts of un-god.',
    'DOOMDASH cares about you. This message cost $0.003 to generate.',
    'Remember: You\'re not an employee. You\'re a CEO of your own delivery business!',
    'Driver wellness check: Are you alive? Great. Keep delivering.',
    'Did you know? DOOMDASH was voted "Most Innovative Disruption" by people who\'ve never delivered food.',
    'Your Hustle Score\u2122 is being calculated. Please continue working.',
    'We\'re a family here at DOOMDASH. A family that charges 28% commission.',
    'Motivational quote: "The grind never stops." \u2014 Our CEO, from his yacht.',
    'Helpful reminder: Breaks are for employees. You\'re an independent contractor!',
    'The algorithm has determined this is a great time to keep working.',
  ],
  pickup: [
    'Order picked up! The customer is watching your dot on the map.',
    'Food acquired! Drive like it matters. (It doesn\'t, to us.)',
    'Pickup confirmed. The clock is ticking. It always is.',
    'Got the order! The customer tipped $0.00 in advance. Stay motivated!',
  ],
  delivery: [
    'Delivered! The customer gave you 4 stars. You needed 5. Sorry.',
    'Nice work! Here\'s your cut. Don\'t spend it all on gas.',
    'Order complete! Only 847 more deliveries until you break even on car repairs.',
    'Delivered! The algorithm smiles upon you. (Metaphorically. It doesn\'t have a face.)',
    'Great delivery! We\'ve already assigned you another one.',
  ],
} as const;

export function getRandomMessage(category: keyof typeof MESSAGES): string {
  const msgs = MESSAGES[category];
  return msgs[Math.floor(Math.random() * msgs.length)];
}
