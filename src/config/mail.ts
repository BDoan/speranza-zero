import type { IconName } from '../ui/icons';

/**
 * What the houses of the valley write after a raid in which something of theirs went to pieces. Nobody has ever paid, and
 * nothing happens to whoever doesn't. What the things are called and what they cost: `src/fx/bill.ts`.
 */
export interface Sender {
  name: string;
  /** The desk it comes from. */
  desk: string;
  sign: IconName;
  /** What stands over the first letter, the second and so on. From then on they are only numbered. */
  titles: string[];
  later: string;
  /** How it begins, and what is printed at its foot. Both go round. */
  opens: string[];
  prints: string[];
  /** Stamped on it, after a raid that was won or lost, and on the copies. */
  stamps: { won: string; lost: string; copies: [string, string] };
  /** Who reads it out: lines they say when it is opened, and each time it is torn up. All of them are in `lines.ts`. */
  voice?: { who: string; opens: string[]; torn: [string, string, string] };
}

/** By the house the things stood in: its folder in the game's files. Every other house belongs to the town. */
export const SENDERS: Record<string, Sender> = {
  hotel: {
    name: 'GRAND HOTEL ACQUAFERMA',
    desk: 'From the desk of The Management',
    sign: 'callbell',
    titles: [
      'YOUR BILL',
      'A FRIENDLY REMINDER',
      'A LESS FRIENDLY REMINDER',
      'FINAL REMINDER',
      'FINAL FINAL REMINDER',
      'THE ONE AFTER THAT',
      'WE ARE NOT ANGRY',
      'JUST DISAPPOINTED',
      'A LETTER FROM OUR LAWYER',
      'OUR LAWYER HAS QUIT',
      'PLEASE',
      'PRETTY PLEASE'
    ],
    later: 'REMINDER NO. ',
    opens: [
      'Thank you for staying with us. Below is what is no longer staying with us.',
      'We hope you enjoyed your stay. The furniture did not.',
      'Breakfast was included. The following was not.',
      'We asked you to make yourself at home. Is this what your home looks like?',
      'Housekeeping has seen your room. Housekeeping would like to lie down.',
      'There is a small difference between the hotel before you and the hotel after you.',
      'You may remember us. We remember you.'
    ],
    prints: [
      'Payable in tokens, cheese or apologies.',
      'Service is not included. Neither is the roof.',
      'Please pay at the front desk, if you have left us one.',
      'If you have paid already, you are somebody else.',
      'We count the towels.',
      'Typed by the Bellhop, who says hi.'
    ],
    stamps: { won: 'LEFT WITHOUT PAYING', lost: 'CARRIED OUT. STILL OWES.', copies: ['COPY FOR OUR FILES', 'COPY FOR OUR LAWYER'] },
    voice: { who: 'The Concierge', opens: ['mine', 'lost', 'hurt', 'chat0'], torn: ['cross', 'back', 'push'] }
  },
  power: {
    name: 'STILLWATER POWER COMPANY',
    desk: 'Department of Things That Used to Work',
    sign: 'bolt',
    titles: [
      'WRITTEN WARNING',
      'SECOND WRITTEN WARNING',
      'FORM 88: BROKEN THINGS',
      'FORM 88-B: BROKEN FORMS',
      'YOU ARE FIRED',
      'YOU ARE STILL FIRED',
      'WHO LETS YOU IN?',
      'WE CHANGED THE LOCK',
      'YOU BROKE THE LOCK'
    ],
    later: 'WARNING NO. ',
    opens: [
      'The following company property is now company parts.',
      'We have finished our safety inspection. The danger is you.',
      'The sign said DO NOT TOUCH. You did not touch it. You shot it.',
      'Days since the last accident: still 0. Thank you for your support.',
      'Nobody has worked here for forty years, and you are still the worst of us.',
      'Please find enclosed: nothing. It broke.'
    ],
    prints: [
      'Wear a helmet while reading.',
      'Payable at the gate, between seven and seven.',
      'Complaints go into the suggestion box. You broke the suggestion box.',
      'This paper is recycled. It used to be a better letter.'
    ],
    stamps: { won: 'CLOCKED OUT EARLY', lost: 'SICK LEAVE DENIED', copies: ['COPY FOR THE FOREMAN', 'COPY FOR THE SHREDDER'] },
    voice: { who: 'The Foreman', opens: ['count', 'idle1', 'stray'], torn: ['hurt', 'angry', 'last'] }
  },
  store: {
    name: 'GALERIE STILLWATER',
    desk: 'Department of No Returns',
    sign: 'storefront',
    titles: ['YOUR RECEIPT', 'YOUR OTHER RECEIPT', 'YOU BROKE IT, YOU BOUGHT IT', 'CUSTOMER OF THE MONTH', 'CUSTOMER OF THE YEAR', 'PLEASE SHOP SOMEWHERE ELSE'],
    later: 'RECEIPT NO. ',
    opens: [
      'Thank you for shopping with us. It was more shooting than shopping.',
      'Congratulations! Everything you broke was 90 percent off. We have added it back on.',
      'We have checked our terms and conditions. You are the reason for all of them.',
      'The mannequins have made a statement. It took them a while.'
    ],
    prints: ['No refunds. No exchanges. No more microwaves.', 'Keep this receipt. You will need something to cry into.', 'Your loyalty card has been revoked. You had 9 of 10 stamps.'],
    stamps: { won: 'LEFT WITHOUT A BAG', lost: 'DROPPED WHILE SHOPPING', copies: ['COPY FOR THE MANNEQUINS', 'COPY FOR SECURITY'] }
  },
  town: {
    name: 'TOWN OF STILLWATER',
    desk: 'Office of Lost and Broken',
    sign: 'town',
    titles: ['A FINE', 'A BIGGER FINE', 'NOT SO FINE', 'ANYTHING BUT FINE', 'A TOWN MEETING ABOUT YOU', 'A SECOND TOWN MEETING ABOUT YOU', 'YOU ARE ON THE AGENDA AGAIN'],
    later: 'FINE NO. ',
    opens: [
      'We are a small town. We had one of each.',
      'The town council has met. It took a while to find chairs.',
      'The mayor would like a word. The word is STOP.',
      'We put up a sign because of you. Then you broke the sign.'
    ],
    prints: ['Payable at the town hall, second hole on the left.', 'The town thanks you for your understanding, and for nothing else.', 'Also open on Sundays. There is no door.'],
    stamps: { won: 'WAS NEVER HERE, OF COURSE', lost: 'STILL OWES US A TABLE', copies: ['COPY FOR THE MAYOR', "COPY FOR THE MAYOR'S MOTHER"] }
  }
};

/** Written under it by hand: a word about the dearest thing on the list, by the beginning of its name. The first that fits counts. */
export const REMARKS: [what: string, text: string][] = [
  ['Chandelier (it', 'It was lying on the floor already. How?'],
  ['Chandelier', 'It survived two wars and 211 weddings. Then it met you.'],
  ['Grand piano', 'It was out of tune. Now it is out of piano.'],
  ['The entire bar', 'We were saving it for a special day. For forty years.'],
  ['Pool table', 'Every ball, every pocket, at once. We are almost impressed.'],
  ['Vase', 'That was not a vase. That was Uncle Ferdinand.'],
  ['Painting', 'She had been smiling since 1911. She has stopped.'],
  ['Bookcase', 'One of them was due back in 1961. We still had hope.'],
  ['Books', 'We were going to read those. Someday.'],
  ['Bed', 'We never met the king. Now he will not come at all.'],
  ['Bunk bed', 'Everybody always wanted the top one. Problem solved.'],
  ['Telescope', 'With that, we might have seen you coming.'],
  ['Sofa', 'We found nine coins in it. We are keeping them.'],
  ['Map table', 'Now nobody here knows where we are.'],
  ['Desk', 'I am writing this on the floor. Guess why.'],
  ['Sideboard', "It stood at the side. It was in nobody's way."],
  ['Toilet', 'There is a line now. A long one.'],
  ['Washbasin', 'Seven years of bad luck. Each.'],
  ['Door, second', 'It had only just got over the last one.'],
  ['Door', 'You could have knocked. Not knocked it OUT.'],
  ['Coats', 'The other people would like a word. They are cold.'],
  ['Suitcase', 'The owner is on the way. It only took forty years.'],
  ['Room service', 'Dinner was on it.'],
  ['Kitchen table', 'The cook is crying into the soup. It needed salt.'],
  ['Canteen table', 'Lunch was still on it. It was about to hatch.'],
  ['Small table', 'It used to wobble. It no longer wobbles. Thank you.'],
  ['Fire extinguisher', 'Next time, try it on a fire.'],
  ['Bubble bath', 'The cellar has never smelled better. We hate it.'],
  ['Red barrel', 'The sign said DANGER. It was not a dare.'],
  ['Parcels', 'One of them was for you.'],
  ['Cable drum', 'That was the spare cable for your lift. Sleep well.'],
  ['Workbench', 'It is still a bench. It no longer works.'],
  ['Bench', 'It sat there for forty years and hurt nobody.'],
  ['Potted plant', 'Gerald was nineteen.'],
  ['Flower bed', 'The flowers would like to know what they did.'],
  ['Dining chair', 'Please remain standing.'],
  ['Chair, uncomfortable', 'Nobody ever liked it. That is no excuse.'],
  ['Armchair', 'It had just got comfortable.'],
  ['Bar stool', 'We will miss it. Our pants will not.'],
  ['Footstool', 'It was THIS tall. And you had to pick on it.'],
  ['Nightstand', 'It had a drawer full of secrets. And mints.'],
  ['Shelf', 'It held everything together. That was its whole job.'],
  ['Crate, large', 'It said FRAGILE in large letters.'],
  ['Crate', 'It said FRAGILE. Thank you for checking.'],
  ['Radio', 'It was playing our song.'],
  ['Display bed', 'Somebody was asleep in that. Sort of.'],
  ['Clothes rail', 'It was out of fashion. Now it is out of order.'],
  ['Jumpers', 'Do you know how long it takes to fold ONE?'],
  ['Mannequin', 'He never took a sick day. Until now.'],
  ['Husband', 'His wife has not noticed yet. No charge.'],
  ['Shoes', 'All of the right ones got away.'],
  ['Toys', 'The children will be told. By you.'],
  ['Perfume', 'We can still smell you from here.'],
  ['Porcelain', 'We had a sign about elephants. We need another sign.'],
  ['Tower of cups', 'Forty years. Not one draught. Then you.'],
  ['Televisions', 'All twelve of them showed you doing it.'],
  ['Television', 'You could have just switched it off.'],
  ['Giant rubber duck', 'He squeaked your name.'],
  ['Tin robot', 'He was the one robot who liked you.'],
  ['Film reels', 'Nobody will ever know how it ends.'],
  ['Popcorn machine', 'It went out doing what it loved.'],
  ['Row of seats', 'That row was reserved.'],
  ['Cheese', 'It was this year’s winner.'],
  ['Bicycle', 'We still have the lock, if you want it.'],
  ['Market stall', 'Everything had to go. Not like that.'],
  ['Ammo box', 'Do not ask why we had one.'],
  ['Plates', 'Fine. You win. The dishes are done.'],
  ['Poster', 'It was holding up the wall.'],
  ['Photograph', 'Those were the days. That was the proof.'],
  ['Hard hat', 'It did its job. Luckily nobody was in it.'],
  ['Parasol', 'It rained anyway.'],
  ['Candles', 'It used to be romantic in here.'],
  ['Scrap', 'It was scrap before. We charge for the surprise.'],
  ['Bus', 'It was always late. Now it is THE late line 42.'],
  ['Lorry', 'Good news: your parcel was delivered. Everywhere.'],
  ['Truck', 'Good news: your parcel was delivered. Everywhere.'],
  ['Small car', 'One careful owner. One careless visitor.'],
  ['Street lamp', 'It was the only bright idea this town ever had.'],
  ['Solar panel', 'It never asked for a thing. Except sun.'],
  ['Barbecue', 'Summer is canceled.']
];

/** For everything else. */
export const REMARK = ['It came with the building. It left with you.', 'We liked that one.', 'It still had three payments to go.'];
