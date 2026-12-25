import type { TraderId } from '../types/game';

/**
 * What people say. Everybody has one idea that all their lines come from; what they look like is in
 * `src/entities/look.ts`. The words are ours: no lines, names or running jokes from other games, films or people.
 * They are spoken too: after a change here, `tools/audio/voices.py` has to record that person again.
 */
export type Moment =
  /** Face to face for the first time in a raid, whether they mean well or not. */
  | 'meet'
  /** A fight with people begins, or with a Warden. */
  | 'fight'
  | 'robot'
  /** The player has got away. */
  | 'lost'
  /** Something to say in a quiet moment, and an answer that has to fit whatever the other one said. */
  | 'chat'
  | 'back'
  | 'hurt'
  | 'load'
  | 'boom'
  /** To "I am not here to fight!" */
  | 'yes'
  | 'no'
  /** Shot by somebody they had a truce with. */
  | 'cross'
  /** The other one of their pair is down; they themselves; the player. */
  | 'mate'
  | 'last'
  | 'won'
  /** Somebody has seen what they do when they think nobody is looking: `src/entities/hobby`. */
  | 'caught'
  /** What the player's toys do to them: down on the ground after a banana peel, out of the snowman, their own legs dance. */
  | 'slip'
  | 'thaw'
  | 'dance';

export interface Voice extends Record<Exclude<Moment, 'chat'>, string> {
  /** Under the name, the first time one meets them. */
  tag: string;
  chat: [string, string];
}

export const VOICES: Record<string, Voice> = {
  Mara: {
    tag: 'Fastest hand in the valley. Slowest to pay.',
    meet: "Don't move. I practiced this entrance all morning.",
    fight: 'Draw! No, the gun. Put the pencil away.',
    robot: 'Tin man at high noon! Well, ten past three.',
    lost: "Come out! I've got a whole speech!",
    chat: ['Squint. Stare. Spit. Got it on my boot again.', 'A real outlaw never asks for a receipt. I need a receipt.'],
    back: "That's exactly what the sheriff said. He cried, too.",
    hurt: "Not the coat! I'm still paying for the coat!",
    load: 'Hold that dramatic pause. Reloading!',
    boom: "Here's what I owe you!",
    yes: 'Fine. Partners. You pay for lunch.',
    no: "This valley's too small for both of us. I measured.",
    cross: 'Stabbed in the back! That was MY plan!',
    mate: 'No! They owed me money!',
    last: 'Tell them I paid my tab. Lie to them.',
    won: 'It was nothing personal. The backpack was personal.',
    caught: 'You saw nothing. The mirror started it.',
    slip: 'That was not part of the entrance!',
    thaw: 'Cold-blooded. I told everybody. Brrr.',
    dance: 'My boots have switched sides!'
  },
  Ilse: {
    tag: "Retired twice. It didn't stick.",
    meet: "Oh, you're far too thin! Hands up, sweetheart.",
    fight: 'Grandma is going to count to three. Two!',
    robot: 'Shoo! Shoo, you big toaster!',
    lost: 'Hide and seek? Oh, lovely. I used to be a sniper.',
    chat: ['I packed eleven sandwiches. Ten of them are ammunition.', 'In my day we robbed dams in proper shoes.'],
    back: "That's nice, dear. Put a scarf on.",
    hurt: 'Ow! And on a Sunday!',
    load: 'One moment, dear. My glasses!',
    boom: 'I baked you something!',
    yes: 'Lovely. You can carry my bag.',
    no: "No, dear. You didn't say please.",
    cross: 'And I was going to put you in my will!',
    mate: "Get up, dear! You'll catch a cold!",
    last: "I'm not angry. I'm disappointed.",
    won: 'There, there. I made you a sandwich for the way home.',
    caught: "Oh! Company! And I'm not even armed. Yes, I am.",
    slip: 'Who left THAT lying around?',
    thaw: 'And THAT is why one wears a scarf!',
    dance: 'Oh, I know this one! Clap along, dear!'
  },
  Bruno: {
    tag: 'Fixes everything. Breaks the rest.',
    meet: 'Right. Who did your armor? This is terrible work.',
    fight: "That'll be four hundred! Plus the call-out fee!",
    robot: 'I can fix that! With bullets!',
    lost: "Typical. Gone the moment there's work to do.",
    chat: ["This dam? Two weeks' work. That was nine years ago.", "I don't need the manual. I AM the manual."],
    back: "I can do that by Thursday. I won't say which one.",
    hurt: 'That goes on your bill!',
    load: 'Union break! Reloading!',
    boom: 'Some demolition required!',
    yes: "Fine. But you're holding the ladder.",
    no: "Sorry, I'm fully booked. Try again in spring.",
    cross: 'And I gave you the discount for friends!',
    mate: 'Oi! That was my apprentice!',
    last: 'The shelf... was supposed to lean...',
    won: "Well, there's the leak.",
    caught: 'It was already broken when I got here!',
    slip: 'Who did this floor? Amateurs!',
    thaw: "There's your problem. Frozen pipes. Mine.",
    dance: 'Dancing costs extra!'
  },
  Tove: {
    tag: 'Carries the team. She has a strap for it.',
    meet: 'You skipped leg day. I can hear it.',
    fight: 'Cardio! My favorite!',
    robot: 'I can bench two of those!',
    lost: "Hiding isn't exercise!",
    chat: ["I don't take the lift. I race it.", 'Four hundred and one. Four hundred and... oh no. One. Two.'],
    back: 'Sounds like somebody needs more squats.',
    hurt: "Pain is just... ow. No. It's pain.",
    load: 'Resting between sets! Reloading!',
    boom: 'Shot put! New personal best!',
    yes: 'Great! Hop on my back.',
    no: 'No deals. Only gains.',
    cross: 'I spotted you! In the gym sense!',
    mate: 'Get up! You still have three sets!',
    last: 'Worth it. Look at... these arms...',
    won: 'Good hustle. Bad everything else.',
    caught: 'I lost count! You made me lose COUNT!',
    slip: 'The splits! New personal best!',
    thaw: 'Ice bath! Great for the muscles!',
    dance: 'Cardio! Surprise cardio!'
  },
  Osk: {
    tag: 'Health and safety. Mostly safety. Never yours.',
    meet: 'Stop. Where is your helmet? Where is my FORM?',
    fight: "That's nine violations! And you're running! Ten!",
    robot: 'Unlicensed machinery! On MY site!',
    lost: 'Hiding is not an approved activity!',
    chat: ['This railing is four centimeters too low. Somebody could die.', "Nine hundred days without an accident. I don't count explosions."],
    back: 'Put that in writing. Three copies.',
    hurt: "I'm filing this under OW!",
    load: 'Safety first! Reloading second!',
    boom: 'Please mind the explosion!',
    yes: 'Approved. Sign here. And here. And here.',
    no: 'Request denied. You may appeal in spring.',
    cross: 'That is a breach of section four!',
    mate: 'Reset the accident board! Back to zero!',
    last: 'This floor... is a slip hazard...',
    won: 'And THAT is why we wear a helmet.',
    caught: 'Mind the cones! MIND THE CONES!',
    slip: 'Where is the wet floor sign? WHERE?',
    thaw: 'I need a form for that. A warm one.',
    dance: 'These moves are not approved!'
  },
  Ludo: {
    tag: 'On holiday. Nobody has the heart to tell him.',
    meet: 'Excuse me! Is this the way to the beach?',
    fight: 'The brochure said NOTHING about this!',
    robot: 'Ooh, a local! Does it do photos?',
    lost: 'Where did that nice angry person go?',
    chat: ['Two stars. The pool is frozen and the staff shoot at you.', 'Excuse me, valley! WHERE... IS... BUFFET?'],
    back: 'Fascinating! Is that included in the tour?',
    hurt: 'I did not book this excursion!',
    load: "Wrong pocket! That's sunscreen!",
    boom: 'I got you a souvenir!',
    yes: 'Lovely! Take a picture of me with the dam.',
    no: "No, thank you. I'm just looking.",
    cross: "I'm telling the hotel about you!",
    mate: 'That was my tour guide!',
    last: 'Can I... still get... a refund?',
    won: "Smile! That's one for the album.",
    caught: 'Is this pool private? I have a ticket!',
    slip: 'Whee! Is this the water slide?',
    thaw: 'The minibar in this place is enormous!',
    dance: 'Evening entertainment! Finally!'
  },
  Petra: {
    tag: 'Drove a school bus for twenty years. Fears nothing.',
    meet: 'Sit down. Face forward. Hands where I can see them.',
    fight: "Don't make me turn this valley around!",
    robot: "I've driven third graders. You don't scare me.",
    lost: "I'm counting heads. I'm one short.",
    chat: ['Who is humming? STOP humming.', 'If you need the toilet, you should have gone before we left.'],
    back: "I don't care who started it.",
    hurt: 'Who threw that? WHO threw that?',
    load: 'Everybody wait! Reloading!',
    boom: 'Last stop! Everybody off!',
    yes: 'All right. Buddy system. Hold hands.',
    no: 'Not without a note from your parents.',
    cross: "I'm calling your mother!",
    mate: "That's it! No more field trips! For anyone!",
    last: 'Somebody... take the wheel...',
    won: 'And that is why we stay in our seats.',
    caught: 'Sorry! This bus is FULL!',
    slip: 'Who was eating on MY bus?',
    thaw: 'Snow day is over! Back to class!',
    dance: 'No dancing while the bus is moving!'
  },
  Anselm: {
    tag: 'Sees the future. About ten seconds late.',
    meet: 'I foresaw this meeting! Just now!',
    fight: 'I predict gunfire! See? SEE?',
    robot: 'A machine will come! Ah. There it is.',
    lost: 'They are behind... something! I am never wrong!',
    chat: ['It will get dark. Probably in the evening.', 'The spirits say: left foot. Now the right foot. They keep it simple.'],
    back: 'As I predicted yesterday. You had just left.',
    hurt: 'I saw that coming! Not in time!',
    load: 'The stars say: reload.',
    boom: 'I foresee a loud noise!',
    yes: 'It is written. I just wrote it.',
    no: 'The stars say no. I also say no.',
    cross: "Betrayal! I should have seen it! It's my whole JOB!",
    mate: "I warned them! Well, I'm warning them now!",
    last: "I see... a light... no, that's the sun...",
    won: 'I knew how this would end. You never asked.',
    caught: 'I did not see that coming. Give me ten seconds.',
    slip: 'Beware of the banana! Ah. Too late.',
    thaw: 'I foresee... snow!',
    dance: 'The spirits want to boogie! I do not!'
  },
  Rike: {
    tag: "Lead singer. The band doesn't know yet.",
    meet: "Want to hear my new song? It's mostly screaming.",
    fight: "This one's called RUN! One, two, three, four!",
    robot: 'Finally! A drummer!',
    lost: "Hey! You'll miss the encore!",
    chat: ['We played one gig. It was a funeral. We killed it.', "What rhymes with dam? Relax, it's a building."],
    back: "That's a lyric. I'm stealing that.",
    hurt: 'Ow! That goes in the chorus!',
    load: 'Changing strings!',
    boom: 'Big finish!',
    yes: 'Cool. Do you play the triangle?',
    no: "No. I'm going solo.",
    cross: 'You are SO out of the band!',
    mate: "My bass player! Nobody will notice, but still!",
    last: 'I always wanted... to fade out...',
    won: 'Thank you! You were a terrible audience!',
    caught: 'No autographs during rehearsal!',
    slip: 'Stage dive! Catch me! Nobody? Ow!',
    thaw: "That's the cover of our next album!",
    dance: "I'm the SINGER! I don't do the dancing!"
  },
  Joss: {
    tag: 'Rides alone. Please ride with him.',
    meet: 'Joss works alone. Where are you going? Can Joss come?',
    fight: "Joss didn't want this! Joss wanted a picnic!",
    robot: 'Joss sees a robot! Everybody stay close to Joss!',
    lost: 'They left. They always leave Joss.',
    chat: ['Silence. Just how Joss likes it. Say something.', 'Joss had a horse. The horse wanted to see other people.'],
    back: "Joss understands. Joss doesn't. But Joss is here.",
    hurt: "Joss is hit! Somebody hold Joss's hand!",
    load: 'Joss needs a moment! And bullets!',
    boom: 'Joss brought you a present!',
    yes: "Best friends! Joss is fine. Joss isn't crying.",
    no: 'Joss has been hurt before.',
    cross: 'Joss made you a BRACELET!',
    mate: 'Not again! Joss just learned their birthday!',
    last: 'Joss rides on. Anyone... coming?',
    won: 'Joss wins. Joss eats alone again.',
    caught: "Whoa, boy! Whoa! It's a very small horse.",
    slip: 'Joss was thrown. There was no horse.',
    thaw: 'Joss was alone in there. It was great. It was awful.',
    dance: 'Joss dances alone. Unless you want to?'
  },
  Nico: {
    tag: 'Live to zero viewers since the network died.',
    meet: 'Chat, look! A real person! Say hi to chat!',
    fight: "Chat, it's happening! Clip it! CLIP IT!",
    robot: 'Chat, do we fight the big robot? Chat says yes!',
    lost: 'Chat, where did they go? Chat? Chat is empty.',
    chat: ["Zero viewers. That's twice as many as last week.", 'Top ten dams to rob before you die. Number one: this one.'],
    back: 'Can you say that again, but louder, into my hat?',
    hurt: "Not the face! That's the thumbnail!",
    load: 'A quick word from our sponsor! Reloading!',
    boom: 'Unboxing video!',
    yes: "Collab! Chat, we're doing a collab!",
    no: "Sorry, you don't have enough followers.",
    cross: 'Unfollowed! Blocked! REPORTED!',
    mate: 'My cameraman! Did you at least get that?',
    last: 'If you liked this... hit... subscribe...',
    won: 'And that was the tutorial.',
    caught: "Chat! CHAT! We've got a viewer!",
    slip: "Clip that, chat! No! DON'T clip that!",
    thaw: "And we're back! The stream froze. So did I.",
    dance: "New dance challenge! I can't stop!"
  },
  Hedda: {
    tag: "Cooks for everyone. Don't ask what.",
    meet: 'You look tasty. TIRED. I said tired.',
    fight: 'Into the pot!',
    robot: 'Too crunchy! But good for stock!',
    lost: 'Come out, little dumpling.',
    chat: ['The soup needs salt, an onion and fewer questions.', "I found a boot. That's dinner AND a spoon."],
    back: 'Interesting. Do you taste of mushrooms?',
    hurt: 'Careful! I bruise like a plum!',
    load: 'Stirring! I mean reloading!',
    boom: "Soup's up!",
    yes: 'Good. You can peel.',
    no: 'You are not on the menu. No, wait. You are.',
    cross: 'No dessert for you! EVER!',
    mate: 'They were almost done!',
    last: 'Turn off... the stove...',
    won: 'Twenty minutes on low heat.',
    caught: 'Get away from my soup! It bites!',
    slip: "THERE'S my banana. For the soup!",
    thaw: 'Never freeze the cook! Only the leftovers!',
    dance: 'What did I put in that soup?'
  },
  Vik: {
    tag: 'Two meters of rage and one knitting pattern.',
    meet: 'HELLO! I AM CALM! THIS IS MY CALM VOICE!',
    fight: 'YOU MADE ME DROP A STITCH!',
    robot: 'FINALLY! SOMETHING I CAN HUG!',
    lost: 'COME OUT! I ONLY WANT TO SHOUT!',
    chat: ['KNIT ONE, PURL TWO! KNIT ONE, PURL TWO!', 'I COUNT TO TEN WHEN I AM ANGRY! I KNOW FOUR NUMBERS!'],
    back: 'I HEAR YOU! AND I VALUE YOU!',
    hurt: 'THAT IS MY KNITTING ARM!',
    load: 'NEW BALL OF WOOL!',
    boom: "CATCH! IT'S WARM!",
    yes: 'FRIENDS! I MAKE YOU A HAT!',
    no: 'NO! BUT THANK YOU FOR ASKING!',
    cross: 'I MADE YOU MITTENS!',
    mate: 'NOW WHO WILL HOLD THE WOOL?',
    last: 'Finish... the scarf...',
    won: 'Shhh. Sleep now, tiny one.',
    caught: 'IT IS A SCARF! IT IS FOR MY MOTHER!',
    slip: 'I AM CALM! THE FLOOR STARTED IT!',
    thaw: 'THIS IS WHY I KNIT! THIS EXACT REASON!',
    dance: 'I AM FURIOUS! I AM GRACEFUL!'
  },
  Lenz: {
    tag: 'Birdwatcher. You just scared the bird.',
    meet: "Ssssh! And it's gone. You owe me a heron.",
    fight: 'Large, loud, no feathers. Not on my list!',
    robot: 'That is NOT a native species!',
    lost: 'Flown off. And I had almost ticked the box.',
    chat: ["There! A lesser spotted... no. That's a mitten.", "Nine years without a single bird. I blame the gunfire."],
    back: 'Quiet. Something with wings is thinking.',
    hurt: "I've been pecked!",
    load: 'Fresh seed! I mean bullets!',
    boom: 'Fly, little one!',
    yes: 'Fine. But walk like a duck.',
    no: 'No. You smell of cat.',
    cross: 'Cuckoo! You absolute CUCKOO!',
    mate: "They've migrated!",
    last: 'Is that... a heron? Typical.',
    won: 'Finally. Quiet.',
    caught: 'Shhh! There was almost a bird!',
    slip: 'I was looking UP!',
    thaw: 'No birds in there either.',
    dance: 'The crane does it like this! I read about it!'
  },
  Sanna: {
    tag: 'Crashed eleven planes. Proud of nine.',
    meet: 'This is your captain speaking. Drop the bag.',
    fight: 'We are now expecting some turbulence!',
    robot: "Bandit at twelve o'clock! What time is it?",
    lost: 'Lost them on the radar. I have no radar.',
    chat: ["I didn't crash it. I parked it in a mountain.", 'I can land anything once.'],
    back: 'Roger. I have no idea what you said.',
    hurt: 'Mayday! They hit my tail!',
    load: 'Please remain seated! Reloading!',
    boom: 'Dropping cargo!',
    yes: 'Welcome aboard. There are no parachutes.',
    no: 'Sorry. This flight is full.',
    cross: "You're off the passenger list!",
    mate: "We've lost an engine!",
    last: 'Brace... brace...',
    won: 'We hope you enjoyed your flight.',
    caught: 'Mayday! Mayday! Bird strike!',
    slip: 'We are expecting some turbulence!',
    thaw: 'Ice removed! Ready for takeoff!',
    dance: 'Autopilot! Who turned on the autopilot?'
  },
  Corin: {
    tag: 'Lumberjack. The trees started it.',
    meet: "You're not a tree, are you? You would tell me, right?",
    fight: 'You remind me of a birch! I HATE birches!',
    robot: 'Metal tree! WALKING metal tree!',
    lost: "They're behind a tree. The TREE is in on it.",
    chat: ['That pine is looking at me again.', "I named my axe Susan. We're taking a break."],
    back: "That's what a tree would say.",
    hurt: 'Splinter! BIG splinter!',
    load: 'Sharpening! I mean loading!',
    boom: 'Heads up! Pine cone!',
    yes: 'Deal. Swear it on this stump.',
    no: 'My father shook hands with an oak once. No.',
    cross: 'I KNEW you had leaves!',
    mate: 'They fell! And I definitely heard it!',
    last: "Don't... plant... anything...",
    won: 'Count the rings. Yep. Finished.',
    caught: 'The tree saw everything! Ask the tree!',
    slip: "Fruit! Now they're throwing FRUIT!",
    thaw: 'I know who did this. It was the pine.',
    dance: "Don't let the trees see this!"
  },
  Amaya: {
    tag: 'Teaches inner peace. At gunpoint.',
    meet: 'Breathe in. Breathe out. Empty your mind. And your pockets.',
    fight: 'Let go of your anger! Let go of your backpack!',
    robot: 'This one has a very blocked energy!',
    lost: 'Come out. This is a safe space. It is not.',
    chat: ["I am calm. I am a lake. I am a lake with a gun.", "Today's mantra is: mine. Mine. Mine. Mine."],
    back: 'And how does that make your knees feel?',
    hurt: 'Ow! Negative energy! In my leg!',
    load: 'Breathe with me! In! Reload! Out!',
    boom: 'Release what no longer serves you!',
    yes: 'Beautiful. Let us hug for nine minutes.',
    no: "I'm hearing a lot of me, me, me. No.",
    cross: 'You have ruined my JOURNEY!',
    mate: 'They have found inner peace! How rude!',
    last: 'Breathe out... and out... and...',
    won: 'Good. Now hold that pose.',
    caught: 'You broke my peace. I had just found it!',
    slip: 'I accept the floor. I accept it... ow.',
    thaw: 'I was one with the snow. We broke up.',
    dance: 'Let the body move. HEY! Not like THAT!'
  },
  Zuri: {
    tag: 'DJ. No fight without a beat.',
    meet: 'You can dance or you can duck. Pick one.',
    fight: 'Put your hands up! Both meanings!',
    robot: 'Somebody turn that thing down!',
    lost: 'Hey! Who killed the music?',
    chat: ['Hear that? Drip, drip, clonk. I can sample that.', 'I play three hundred shows a year. People come to two.'],
    back: 'Love it. Now say it with more bass.',
    hurt: 'Ow! And off the beat!',
    load: 'Flipping the record!',
    boom: 'Wait for the drop!',
    yes: "You're on the guest list.",
    no: 'Not on the list. Not in those shoes.',
    cross: 'And I played your song!',
    mate: "We're losing the dance floor!",
    last: 'One more... song...',
    won: "And that's closing time.",
    caught: 'That scratch? That was on purpose!',
    slip: "That's not the drop I had in mind!",
    thaw: 'Coolest set I ever played.',
    dance: "Who's playing? This is GOOD! I hate it!"
  },
  Noor: {
    tag: 'Draws maps. Has never once arrived.',
    meet: 'Quick question. Which country is this?',
    fight: "You're not on my map! Hold still!",
    robot: 'I drew that as a HILL!',
    lost: 'They were right here! Or there. What is here?',
    chat: ["Left at the dam. Which dam? THAT'S a dam?", "I'm not lost. I'm early for somewhere else."],
    back: 'Fine. But is it north?',
    hurt: "I'm marking this spot as OW!",
    load: "It's in here somewhere! Reloading!",
    boom: 'Time to redraw this bit!',
    yes: 'Wonderful! Do you know where the lift is?',
    no: 'Too late. I already drew you with horns.',
    cross: 'I drew you with a SMILE!',
    mate: 'They went the wrong way!',
    last: 'So THIS is where... I am...',
    won: "X marks the spot. That's you.",
    caught: 'Finally! Are you... here? Where is here?',
    slip: "So THAT'S where down is!",
    thaw: 'I was at the North Pole! By accident!',
    dance: 'Left foot, right foot... which one is left?'
  },
  Yun: {
    tag: 'Small. Old. Undefeated.',
    meet: "I'm seventy-two and my knees hurt. Let's make this quick.",
    fight: "I have a good hand. The other one's got a gun.",
    robot: "I've buried bigger appliances than you.",
    lost: "I can wait. I'm old. I'm very good at it.",
    chat: ["I don't cheat at cards. I win in advance.", 'Somebody called me cute once. Once.'],
    back: "I'll bet you your boots that's wrong.",
    hurt: "That's ONE. You get one.",
    load: 'Shuffling the deck!',
    boom: 'I raise you!',
    yes: 'Fine. I hold the loot. I hold ALL the loot.',
    no: 'No. You have a terrible poker face.',
    cross: 'Oh, sweetie. Bad bet.',
    mate: 'How sad. More for me.',
    last: 'Best... two out of three?',
    won: 'The house wins.',
    caught: "You're next. The boards were the warm-up.",
    slip: 'I meant to sit down.',
    thaw: 'Who put a carrot on my face? WHO?',
    dance: 'Fine. But I lead.'
  },
  Greta: {
    tag: 'Names every robot. Cries at every wreck.',
    meet: "Did you shoot Gerald? Tell me you didn't shoot Gerald.",
    fight: 'This is for GERALD!',
    robot: "Barbara, no! It's me! It's Greta!",
    lost: 'Kevin would have found you by now!',
    chat: ["The big one is called Kevin. He's scared of stairs.", "They're not evil. They're just badly installed."],
    back: 'A robot would have said that nicer.',
    hurt: 'Ow! A robot would have missed!',
    load: 'Feeding time!',
    boom: 'Sorry! Sorry! Sorry!',
    yes: 'All right. But you apologize to Gerald.',
    no: 'Not until you have oiled somebody.',
    cross: "You're worse than an update!",
    mate: 'Oh no! Still not as sad as Gerald.',
    last: 'Can I be... a robot... next time?',
    won: 'Gerald sends his regards.',
    caught: "Not now! We're burying Gerald!",
    slip: 'Gerald would have laughed at that.',
    thaw: "So THAT'S what standby feels like!",
    dance: "I'm malfunctioning! It's wonderful!"
  },
  Oona: {
    tag: 'The nicest person who ever robbed you.',
    meet: "Hiii! I'm robbing you! Isn't that exciting?",
    fight: 'Yay! A gunfight!',
    robot: 'Aww! Look at its little murder legs!',
    lost: "Come ouuut! I've got snacks! And bullets!",
    chat: ['I love mornings! I love evenings! I stole both of these shoes!', "I send everyone I rob a thank-you card. The stamps are killing me."],
    back: 'Oh my gosh, SAME!',
    hurt: 'Ouchie! Great shot, though!',
    load: 'Just one teeny tiny second!',
    boom: 'Surpriiise!',
    yes: 'Yay! Sleepover!',
    no: 'Aww, no. But great question!',
    cross: 'That is NOT friendship!',
    mate: "Oh no! I'll send their family a card!",
    last: 'You did... so good...',
    won: 'You were a wonderful victim! Five stars!',
    caught: 'Oops! You popped Barbara!',
    slip: 'Wheee! Ten out of ten! Would fall again!',
    thaw: 'I was a snowman! I was a SNOWMAN!',
    dance: 'Best robbery EVER!'
  },
  Dalia: {
    tag: 'Fashion critic. Your outfit is a crime.',
    meet: 'Oh, honey. No. Who did this to you?',
    fight: "I'm not shooting you. I'm shooting that jacket.",
    robot: 'Rust? In THIS season?',
    lost: 'I can still smell that jacket.',
    chat: ['Grey sky, grey wall, grey floor. Who decorated this? Fog?', 'I wear white to a gunfight. THAT is confidence.'],
    back: "I can't take you seriously in those shoes.",
    hurt: 'On IVORY! You animal!',
    load: 'New magazine! The good kind!',
    boom: 'This will look better on you!',
    yes: 'Fine. But walk ten steps behind me.',
    no: 'With those trousers? Absolutely not.',
    cross: 'Betrayal is SO last year!',
    mate: 'They died as they dressed. Badly.',
    last: 'Bury me... in the other coat...',
    won: 'You wore THAT to die in? Brave.',
    caught: "Don't look! It isn't finished!",
    slip: 'Yellow? On THIS floor?',
    thaw: 'White is SO last winter, darling.',
    dance: "Darling, I don't dance. I am being danced!"
  },
  Suri: {
    tag: "Invisible. Please don't look at her.",
    meet: "You can't see me. Stop looking at me.",
    fight: "How did you see me? I'm a BUSH!",
    robot: "It can't see me. It can't see me. It can SEE me!",
    lost: "Wow. They're good. They're really good.",
    chat: ['I am the wind. The wind that stepped on a twig.', 'Six years in the shadows. My mother misses me.'],
    back: "Who said that? Nobody. I'm not here.",
    hurt: 'Who shoots a bush? WHO?',
    load: "You didn't hear that click!",
    boom: 'That was also the wind!',
    yes: "Fine. But we never met. We're not meeting now.",
    no: "No. There's nobody here.",
    cross: 'I let you see me! On PURPOSE!',
    mate: 'Wow. They are hiding really well.',
    last: 'Nobody... saw... that...',
    won: "You never saw me. No, really. You didn't.",
    caught: "I'm a bush. Bushes can't shoot. Usually.",
    slip: 'Nobody saw that. Right? NOBODY saw that.',
    thaw: 'Best disguise I ever had!',
    dance: 'Shadows are NOT supposed to do this!'
  },
  Imani: {
    tag: 'Commands a squad of one. Morale is mixed.',
    meet: 'Halt! Who goes there? And why so slowly?',
    fight: "Squad, attack! That's me! I'm attacking!",
    robot: "Enemy armor! Squad, take cover! Yes, ma'am!",
    lost: "Squad, spread out! Ow! That's as far as I spread!",
    chat: ["At ease. I can't. I never learned how.", 'I promoted myself this morning. There was cake.'],
    back: 'Is that an order? I give the orders. Do it anyway.',
    hurt: "I'm giving myself a medal for this!",
    load: 'Squad, cover me! Nobody? Fine!',
    boom: 'Artillery! By hand!',
    yes: "Welcome to the army. You're in charge of lunch.",
    no: 'Negative! We took a vote! It was close!',
    cross: 'MUTINY!',
    mate: "Soldier down! I'll write a very short letter!",
    last: 'Soldier... you are... dismissed...',
    won: 'Write that down, squad. Page one.',
    caught: 'Troops! ATTACK! ... Troops?',
    slip: "Soldier down! It's me! I'm the soldier!",
    thaw: 'The winter campaign is lost!',
    dance: 'Who gave the order to dance? WHO?'
  },
  Wanda: {
    tag: 'Says she owns the valley. Rent is due.',
    meet: "You're standing on my rock. That's nine fifty.",
    fight: 'Consider this your eviction notice!',
    robot: "No pets! It's in the lease!",
    lost: 'You can hide, but the rent keeps running!',
    chat: ['Bright, airy, no roof. I call that a studio.', 'The river is three months behind.'],
    back: 'Is that a complaint? Complaints cost extra.',
    hurt: 'There goes your deposit!',
    load: 'Raising the rent!',
    boom: 'Renovations!',
    yes: 'Month to month. Cash only.',
    no: 'No. You look like you own a drum kit.',
    cross: "You'll never rent in this valley again!",
    mate: 'Well. Their room is free now.',
    last: 'Water the plants... then charge them...',
    won: 'Vacant. Just how I like it.',
    caught: 'Viewings are by appointment only!',
    slip: 'That peel is living here without a lease!',
    thaw: 'Heating is NOT included!',
    dance: "I'm filing a noise complaint! Against ME!"
  },
  Mei: {
    tag: 'Delivers anywhere. Mostly bullets.',
    meet: 'Package for: whoever is in the way. Is that you?',
    fight: 'Express delivery!',
    robot: 'Dog! Big dog! BIG METAL DOG!',
    lost: "I'll leave a card. Sorry we missed you.",
    chat: ['Nobody was home. So I left it in the river.', "It says handle with care. I don't know what that means."],
    back: 'Great story. Sign here.',
    hurt: 'This side UP! UP!',
    load: 'Next parcel!',
    boom: "I'll just leave this on your porch!",
    yes: 'Signed and accepted. No returns.',
    no: 'Sorry. Wrong address.',
    cross: 'You just lost your free shipping!',
    mate: 'Damaged in transit!',
    last: 'Return... to sender...',
    won: 'Delivered. Left with: the ground.',
    caught: 'Careful! Some of these tick!',
    slip: 'Express delivery! To the floor!',
    thaw: 'Delayed by weather! Sorry!',
    dance: 'This was NOT on my route!'
  },
  Carla: {
    tag: 'Knows everything about everyone. Shares it for free.',
    meet: "Oh, it's YOU! I've heard so much. None of it good.",
    fight: 'Wait till I tell everyone about THIS!',
    robot: 'I know what you did to the generator, tin can!',
    lost: "I'll find out where you are! I ALWAYS find out!",
    chat: ["Did you hear? Bruno's shelf fell down. On Bruno.", "I don't gossip. I broadcast."],
    back: 'No! He did NOT! With WHOM?',
    hurt: 'Who taught you to aim? I bet I know who!',
    load: "Wait, I'm not finished! Reloading!",
    boom: "I'm dropping some news!",
    yes: 'Deal! Now tell me everything. Start with your ex.',
    no: 'I know what you did on lift two. No.',
    cross: 'Oh, EVERYONE is going to hear about this!',
    mate: 'And they still owed money to Mara!',
    last: 'I never told you... about Otto...',
    won: 'You will never guess who I just shot!',
    caught: "I have to hang up. They're HERE.",
    slip: "Don't you DARE tell anyone!",
    thaw: 'Five seconds in there! What did I miss?',
    dance: "Did you hear who can't dance? ME!"
  },
  Signe: {
    tag: 'Not a witch. Worse: an accountant.',
    meet: "For the last time, it's a hat. I do taxes.",
    fight: 'You are being AUDITED!',
    robot: 'Depreciating asset, straight ahead!',
    lost: "They've gone offshore.",
    chat: ['One bat, two bats, three bats. Deductible.', "I didn't curse him. I sent him an invoice."],
    back: 'And how would you like to declare that?',
    hurt: "That's a personal loss!",
    load: 'Carry the one! Reloading!',
    boom: 'Time to liquidate!',
    yes: "Sixty-forty. I'm the sixty. And the forty.",
    no: 'The numbers say no. Cold, beautiful numbers.',
    cross: 'That is FRAUD!',
    mate: 'Write them off!',
    last: 'My books... are... balanced...',
    won: 'Filed. Under F. For flat.',
    caught: 'An audit? NOW?',
    slip: "That's a loss. A total loss.",
    thaw: 'My assets were frozen!',
    dance: 'This is NOT deductible!'
  },
  Tamsin: {
    tag: 'Holds the record for falling off things.',
    meet: 'Watch this! No, wait. Watch THIS!',
    fight: "Let's do something really stupid!",
    robot: "I'm going to ride it! Don't tell me not to ride it!",
    lost: 'Hiding? Boooring! Jump off something!',
    chat: ["See that dam? I'm going to jump it. I found a tray.", "I've broken every bone once. I'm on round two."],
    back: 'I could jump over that.',
    hurt: 'Wooo! That HURT! Again!',
    load: 'Hold my soup! Reloading!',
    boom: 'No hands!',
    yes: "Yeah! Can you catch? You'll need to catch.",
    no: 'Nah. You look like you use handrails.',
    cross: 'That was the worst thing ever! Respect!',
    mate: "They didn't stick the landing!",
    last: 'Did... did anyone film that?',
    won: 'Nine out of ten! You lost a point for crying.',
    caught: 'I meant to do that!',
    slip: 'YES! New record!',
    thaw: 'Again! Again! Do it again!',
    dance: 'My legs are doing stunts without me!'
  },
  Ngozi: {
    tag: 'Retired judge. Kept the gavel.',
    meet: "Court is in session. You're already guilty.",
    fight: 'This court finds you within range!',
    robot: 'Objection! SEVERAL objections!',
    lost: "Fleeing the court? That's another year!",
    chat: ['I once gave a man forty years. For chewing.', 'Silence in the valley! Thank you.'],
    back: 'Overruled.',
    hurt: 'Contempt! CONTEMPT of court!',
    load: 'Short recess!',
    boom: 'My closing argument!',
    yes: "Granted. You're out on good behavior.",
    no: 'Denied! Next case!',
    cross: "That's perjury! With a GUN!",
    mate: 'Strike that from the record!',
    last: "I'd like... to appeal...",
    won: 'Case dismissed.',
    caught: 'Contempt of court!',
    slip: 'Order! Order on the floor!',
    thaw: 'Frozen! Without a trial!',
    dance: 'Objection! To my own knees!'
  },
  Runa: {
    tag: 'Thinks this is summer.',
    meet: "Phew! Hot today, isn't it? I can almost feel my face.",
    fight: 'Good! I was getting too warm!',
    robot: 'Ooh! Shade!',
    lost: 'Maybe they melted.',
    chat: ["Minus twelve. At home that's swimsuit weather.", 'I took off my second hat. Living on the edge.'],
    back: "That's the heat talking.",
    hurt: 'Finally, some fresh air in this coat!',
    load: "My fingers aren't even frozen! Weird! Reloading!",
    boom: 'Snowball!',
    yes: "Sure! Want ice cream? It's snow.",
    no: 'No. You would only melt.',
    cross: 'That was cold. And I KNOW cold.',
    mate: "They're cooling down!",
    last: 'Ooh. What a... nice breeze...',
    won: "Lie down in the snow. It's lovely.",
    caught: "Want some? It's melting! It isn't.",
    slip: 'Wheee! Banana split!',
    thaw: 'Ahh! Now THAT was refreshing!',
    dance: 'Beach party!'
  },
  Vesna: {
    tag: 'Knows the truth. All nine of them.',
    meet: "You're not real. That's fine. Neither is Tuesday.",
    fight: "THEY sent you! Who are they? EXACTLY!",
    robot: 'They work for the pigeons! ALL of them!',
    lost: 'Gone. As if they were never here. WERE they?',
    chat: ["What is the dam hiding? Water. That's what they SAY.", 'The moon is a lamp. I have seen the switch.'],
    back: "That's what they WANT you to say.",
    hurt: "It was an inside job! It's inside my leg!",
    load: "Bullets aren't real! But I need more!",
    boom: 'Here is my evidence!',
    yes: 'I trust nobody. Except you. And Dave.',
    no: 'Nice try, pigeon.',
    cross: "I KNEW it! It's on my wall! With string!",
    mate: 'They got too close to the truth!',
    last: 'It was the ducks... all along...',
    won: 'Another one who knew too much. About pigeons.',
    caught: "They've found my frequency!",
    slip: 'The bananas are in on it!',
    thaw: 'They tried to preserve me! For a museum!',
    dance: "They've hacked my legs!"
  },
  Otto: {
    tag: 'Has a story about this. A long one.',
    meet: 'This reminds me of the winter of sixty-one. Sit down.',
    fight: 'In my day, people were shot PROPERLY!',
    robot: 'We had bigger ones! And they had manners!',
    lost: 'Vanished! Just like my goat!',
    chat: ['So there I was. No trousers. One goat. Anyway.', 'I ran this lift for forty years. It was always late.'],
    back: "That's nothing. I was once married to a lighthouse.",
    hurt: 'Same spot as in sixty-four!',
    load: 'Where was I? Ah, yes. Reloading.',
    boom: 'This one is from my collection!',
    yes: 'Good! So. Chapter one. I was born.',
    no: 'You remind me of my brother. I shot at him too.',
    cross: 'And I was just getting to the good part!',
    mate: 'They never heard the end of the goat story!',
    last: 'And that... is how I...',
    won: "And THAT'S how I met you.",
    caught: "And you've just missed the best part!",
    slip: 'And THAT is how I lost the goat.',
    thaw: 'Colder than the winter of sixty-one!',
    dance: 'This reminds me of my wedding. Same panic.'
  },
  Kofi: {
    tag: 'Went for a jog nine years ago. Still going.',
    meet: "Can't stop! Heart rate! What's your name? Too slow!",
    fight: 'Interval training! Go, go, GO!',
    robot: 'Follow that robot! It sets the pace!',
    lost: 'I can run longer than you can sit!',
    chat: ['Walking is running without dreams.', 'Only eleven thousand laps to go.'],
    back: 'Say it while running! It counts double!',
    hurt: 'Side stitch! No, wait. Bullet!',
    load: 'Water break! Reloading!',
    boom: 'Pass it on!',
    yes: "Great! Keep up. You won't.",
    no: 'No time! Personal best!',
    cross: 'False start! FALSE START!',
    mate: 'They hit the wall!',
    last: 'Is this... the finish line?',
    won: 'You really should stretch first.',
    caught: "Not now! I'm nearly there!",
    slip: 'Still moving! Technically, still moving!',
    thaw: 'My average! You ruined my average!',
    dance: 'Keep the heart rate up! Keep it UP!'
  },
  Haru: {
    tag: "It's a bathrobe. It's been a long morning.",
    meet: 'I went out to get the paper. That was four years ago.',
    fight: "I haven't even had my coffee!",
    robot: 'Is that my newspaper? That is NOT my newspaper.',
    lost: 'If you find my slippers in there, shout!',
    chat: ["I left the bath running. That's probably this lake.", "People think it's a uniform. It's a towel with sleeves."],
    back: "Can this wait? I'm still in my robe.",
    hurt: 'Right in the breakfast!',
    load: 'Now, where are my pockets?',
    boom: 'Bath bomb!',
    yes: 'Good. Do you have a towel?',
    no: 'Come back after nine.',
    cross: "I'm not dressed for this!",
    mate: 'And they had the house key!',
    last: 'Somebody... turn off... the tap...',
    won: "I'm going back to bed.",
    caught: "Mmf! Do you MIND? I'm in the bathroom!",
    slip: 'Ah! THERE is the soap!',
    thaw: 'NOW I need a hot bath.',
    dance: 'Hold the robe! Somebody hold the ROBE!'
  },
  Emil: {
    tag: "Writing his thesis about this. You're in chapter four.",
    meet: 'Quick survey! From one to ten, how robbed do you feel?',
    fight: 'Fascinating! The subject is hostile!',
    robot: 'Citation needed! CITATION needed!',
    lost: 'My data is running away!',
    chat: ['My professor said: do field research. This is a field.', "It isn't robbery. It's a scholarship with a gun."],
    back: 'Could you repeat that for the footnotes?',
    hurt: 'Peer review HURTS!',
    load: 'Turning the page!',
    boom: "It's an experiment! Stand still!",
    yes: "Excellent! I'll thank you on page ninety.",
    no: 'My supervisor says no. She scares me more than you do.',
    cross: "I'm changing your grade!",
    mate: 'There goes half my sample!',
    last: 'I almost... had... a conclusion...',
    won: 'The results are conclusive.',
    caught: "I had a sentence! Now it's GONE!",
    slip: 'Footnote: ow.',
    thaw: 'Chapter six: hypothermia.',
    dance: 'This goes in the appendix!'
  },
  Idris: {
    tag: "Narrates his own life. It's getting good.",
    meet: 'And then he met a stranger. The stranger had loot.',
    fight: 'The stranger reached for a gun. It was a mistake.',
    robot: 'Something large came round the corner. He sighed.',
    lost: 'They had vanished. He pretended this was the plan.',
    chat: ['He walked on. Dramatically. His left shoe squeaked.', 'It was a cold day. As cold as... a very cold thing.'],
    back: 'Interesting, he lied.',
    hurt: 'Ow, he whispered, very loudly!',
    load: 'He reloaded. It took longer than in the movies.',
    boom: 'He threw it. Critics called it a blast.',
    yes: 'And so, against all advice, they became friends.',
    no: 'No, he said. The audience gasped.',
    cross: 'A twist! He HATED twists!',
    mate: 'And then there was one. He had never liked math.',
    last: 'And so he died... To be continued.',
    won: 'The stranger lay down. The end. Sequel pending.',
    caught: 'Suddenly, the audience attacked!',
    slip: 'He fell. The audience gasped.',
    thaw: 'He came back from the ice. Nobody had noticed.',
    dance: 'Against his will, he was magnificent.'
  },
  Tadeo: {
    tag: 'Restaurant critic. The valley gets one star.',
    meet: 'Open your bag, please. I only want to see the menu.',
    fight: 'The service here is APPALLING!',
    robot: "Waiter! There's a robot in my soup!",
    lost: 'The waiter has vanished. How typical.',
    chat: ['Canned beans, older than me. Bold. Fruity. Slightly alive.', "I found a sandwich on the road. Four stars. Somebody must miss it."],
    back: 'Hm. A bit salty. Needs work.',
    hurt: 'I ordered this MEDIUM!',
    load: 'Next course!',
    boom: 'Compliments of the chef!',
    yes: 'Exquisite. You are buying dessert.',
    no: 'Send that back to the kitchen.',
    cross: 'ZERO stars! Zero!',
    mate: "And they hadn't paid the bill!",
    last: 'The check... please...',
    won: 'Overdone.',
    caught: 'The service here is TERRIBLE!',
    slip: 'Overripe! And badly presented!',
    thaw: 'Served COLD! Send me back!',
    dance: 'Dinner AND a show? One and a half stars!'
  },
  Sven: {
    tag: 'Fears nothing. Except the small ones with legs.',
    meet: 'Is there a spider behind you? Check. CHECK NOW.',
    fight: 'Good! You only have two legs!',
    robot: 'Legs! It has SO MANY LEGS!',
    lost: 'Search the corners! For webs! And for them!',
    chat: ['I wrestled a bear once. Then a moth landed on me. I moved house.', 'Something touched my neck. Something TOUCHED my NECK!'],
    back: "Does it have legs? Then I don't want to know.",
    hurt: "Ha! Only a bullet! It wasn't a spider? HA!",
    load: 'If anything crawls on me now, I scream!',
    boom: 'For the ones under the bed!',
    yes: 'Good. You sleep by the door. You check the shoes.',
    no: 'No! You look like you keep a hamster!',
    cross: 'That was SPIDER behavior!',
    mate: "Was it a spider? Tell me it wasn't a SPIDER!",
    last: 'No worms... tell them... no worms...',
    won: 'Stay down. And keep the ants off me.',
    caught: "Don't move! It's right behind you!",
    slip: 'Something soft! I stepped on something SOFT!',
    thaw: 'No spiders in there. Can I go back?',
    dance: "Get it OFF me! Oh. It's music."
  },
  Baptiste: {
    tag: 'Will sell you your own backpack.',
    meet: 'My friend! Today only: your life, half price!',
    fight: 'Everything must go! Especially you!',
    robot: 'One previous owner! Hardly any blood on it!',
    lost: 'Come back! I can go lower!',
    chat: ['I sold ice to Ulf. Ulf SELLS ice.', "This is genuine gold. Well. It's genuinely yellow."],
    back: 'For you? I can do that for twelve.',
    hurt: 'Slightly used! Still in excellent condition!',
    load: 'Restocking!',
    boom: 'Free sample!',
    yes: 'Sold! No refunds, no questions, no refunds!',
    no: "I can't go that low. I have children. Probably.",
    cross: "You'll hear from my lawyer! That's also me!",
    mate: 'That was a limited edition!',
    last: 'My final... offer...',
    won: 'A pleasure doing business.',
    caught: 'A customer! No refunds!',
    slip: 'Banana peel! Hardly used! Make me an offer!',
    thaw: 'Fresh out of the freezer! Good as new!',
    dance: 'Dance lessons! Two for one! Help!'
  },
  Goran: {
    tag: 'Nobody has ever understood a word.',
    meet: 'Mmmf! Mmf mmf mmmf? (He seems friendly.)',
    fight: 'MMMF! MMF! (He seems less friendly.)',
    robot: 'Mmf mmf MMMF! (Something about rust.)',
    lost: 'Mmmf? Mmf? (He is looking. We think.)',
    chat: ['Mmmf mmf. Mmf mmmf mmf mmf. (It is a poem.)', 'Mmf mmf mmmf. (Directions to a hidden treasure.)'],
    back: 'Mmf. (He disagrees.)',
    hurt: 'MMF! (Language!)',
    load: 'Mmf mmf! (He is reloading. Or hungry.)',
    boom: 'Mmf! (Run.)',
    yes: 'Mmmf mmf! (You are family now.)',
    no: 'Mmf mmf. (That was a no.)',
    cross: 'MMMF MMF MMF! (We cannot print that.)',
    mate: 'Mmmf... mmf... (That was beautiful, actually.)',
    last: 'Mmf... mmf... (Where the treasure is.)',
    won: 'Mmf mmf mmmf. (He says: nice try.)',
    caught: 'MMMF! (Loud, but still unclear.)',
    slip: "MMF! (You don't want to know.)",
    thaw: 'Mmm-mmf-mf. (His mumble is frozen.)',
    dance: 'Mmf mmf MMF! (That was the chorus.)'
  },
  Jin: {
    tag: 'Blames the lag. There is no lag.',
    meet: 'Whoa. Nice graphics on this one.',
    fight: "First try! I'm getting this first try!",
    robot: "Boss fight! Where's its health bar?",
    lost: 'They glitched through a wall! CHEATER!',
    chat: ["I've been stuck on this level for six years.", 'If I walk into this corner, do I get a secret?'],
    back: 'Skip. Skip dialogue. SKIP!',
    hurt: 'LAG! That was LAG!',
    load: 'Pause! PAUSE! Why is there no pause?',
    boom: 'Which button was it? Oh. THAT button.',
    yes: 'Co-op mode! Finally!',
    no: 'No thanks. You look like a side quest.',
    cross: "Reported! That's a ban!",
    mate: "They'll respawn! They'll respawn, right?",
    last: "I didn't... save...",
    won: "Too easy. I'm turning up the difficulty.",
    caught: 'Whoa! Who un-paused you?',
    slip: 'Who put ice physics in this level?',
    thaw: 'The whole game froze! I TOLD you!',
    dance: "I didn't press that button!"
  },
  Mato: {
    tag: 'Was asleep. You will pay for that.',
    meet: 'You woke me up. Do you know what happened to the last one?',
    fight: 'Shhh! I was having the GOOD dream!',
    robot: 'Can somebody turn off that alarm clock?',
    lost: "Good. Wake me when they're back.",
    chat: ["I'm not lazy. I'm charging.", "If I close one eye, that's half a nap."],
    back: 'Mm-hm. Mm-hm. What?',
    hurt: "Okay! I'm up! I'm UP!",
    load: 'Five more minutes!',
    boom: 'Your wake-up call!',
    yes: 'Good. You take the first watch. And the second.',
    no: 'Let me sleep on it. No.',
    cross: 'I closed my eyes ONE time!',
    mate: 'Lucky. They get to lie down.',
    last: 'Finally...',
    won: 'Good night.',
    caught: 'Get out of my dream! I was winning!',
    slip: 'Finally. Lying down.',
    thaw: 'Best nap of my life. Put me back.',
    dance: 'This is sleepwalking. With style.'
  },
  Ulf: {
    tag: 'Sells ice on a glacier. Business is slow.',
    meet: 'Ice! Fresh ice! Why does NOBODY want ice?',
    fight: 'Buy something or get out!',
    robot: "A customer! Oh. It's one of THOSE customers.",
    lost: 'Fine! More ice for me!',
    chat: ['I sold one cube in October. We had a party.', 'You know my competition? The ground. The ground gives it away.'],
    back: 'You know what goes well with that? Ice.',
    hurt: 'I should put ice on that! I have SO MUCH ICE!',
    load: 'Refilling the tray!',
    boom: 'Buy one, get one FREE!',
    yes: 'Partners! You carry the ice.',
    no: 'You said no to my ice. Now I say no.',
    cross: 'I gave you the GOOD ice!',
    mate: 'That was my only customer!',
    last: 'Keep me... on ice...',
    won: "That's going to need some ice.",
    caught: "Wait! Don't go! Half price! FREE!",
    slip: 'On a BANANA! Ice, I would understand!',
    thaw: "You gave it away? For FREE? I'm ruined!",
    dance: 'Buy one dance, get one cube!'
  },
  Casimir: {
    tag: 'Villain. Has cards printed.',
    meet: 'At last we meet! I have prepared a short speech. Forty pages.',
    fight: 'So! You DARE! Hold on, I lost my page.',
    robot: "My mechanical army! It's not mine? Then shoot it!",
    lost: 'Yes! FLEE! That is in the script too!',
    chat: ['Mwah ha ha. MWAH ha ha? Mwah ha HA. Which one is scarier?', 'Every villain needs a lair. I have a very good shed.'],
    back: 'Silence, minion! Sorry. Colleague.',
    hurt: 'You interrupted my MONOLOGUE!',
    load: "A villain never runs out of bullets! I'm out of bullets!",
    boom: 'Behold! My masterpiece!',
    yes: "Very well! An evil alliance! I'll print new cards.",
    no: 'Never! I have told everyone we are enemies!',
    cross: 'Betrayed! Marvelous! I mean, how DARE you!',
    mate: 'My henchman! Do you know what those COST?',
    last: 'Curse you... whoever you are... page forty...',
    won: "Mwah ha ha! Yes. That's the one.",
    caught: 'You saw no cat. There is no cat!',
    slip: 'All part of the plan! Page nine!',
    thaw: 'A villain is ALWAYS cold!',
    dance: 'Stop it! Evil does NOT shimmy!'
  },
  Dario: {
    tag: "It's his birthday. Again.",
    meet: "It's my birthday! What did you bring me?",
    fight: 'Wooo! Surprise party!',
    robot: 'Who ordered the robot? Best party EVER!',
    lost: 'Is this hide and seek? Is there a prize?',
    chat: ["I'm turning twenty-nine. For the sixth time this month.", 'Skull paint goes with everything. Weddings. The dentist.'],
    back: 'Is that my present? Is it a pony?',
    hurt: "Ow! You can't shoot people on their BIRTHDAY!",
    load: 'More candles!',
    boom: 'Blow out the candle!',
    yes: 'Yes! You get cake! There is no cake!',
    no: "You didn't even WRAP anything!",
    cross: 'Worst. Birthday. Ever.',
    mate: 'They were supposed to bring the cake!',
    last: "I didn't... make... a wish...",
    won: 'Best present ever!',
    caught: "You'll spoil the wish!",
    slip: 'Worst present EVER!',
    thaw: 'An ice cake! I WAS the ice cake!',
    dance: "It's a party! It's MY party!"
  },
  Femi: {
    tag: "World famous. You've heard of him. No? Wow.",
    meet: "Yes, it's me. THE Femi. Breathe. It's okay.",
    fight: 'No autographs during the gunfight!',
    robot: 'Paparazzi!',
    lost: 'Who walks out in the middle of ME?',
    chat: ["I don't carry my own bags. Today is an exception. For nine years.", 'This is my good side. This is also my good side.'],
    back: 'Talk to my agent. He quit.',
    hurt: 'Do you know WHO you are shooting?',
    load: 'Costume change!',
    boom: 'Something for the fans!',
    yes: 'You may be my entourage.',
    no: 'My people would call your people. No.',
    cross: 'I was going to put you in my MOVIE!',
    mate: 'My stunt double! They did all my best work!',
    last: 'Get me... a better... ending...',
    won: "You're welcome. It was an honor for you.",
    caught: 'No photos! Fine. One. This side.',
    slip: 'Cut! CUT! Use the other take!',
    thaw: 'A statue of me! Finally! Do another one!',
    dance: 'My choreographer will hear about this!'
  }
};

/** Said by everybody now and then, and useful to know: they have heard something, they come closer, they go round. */
const LOOK = ['What was that?', 'Did you hear that?', 'Hold on. Listen.', 'Somebody is there.'];
const PUSH = ['Moving in!', 'I am going in!', 'Getting closer!', 'Now! Go!'];
const FLANK = ['Going round!', 'I take their side!', 'Round the back!', 'From the side!'];
export type Signal = 'look' | 'push' | 'flank';
/** What only those have to say who are at work: see `WorksVoice`. */
export type Duty = 'hat' | 'bare' | 'count' | 'angry' | 'power' | 'vault' | 'stray';
/** Everything somebody in the valley can say, by the name it is recorded under. */
export type Line = Exclude<Moment, 'chat'> | 'chat0' | 'chat1' | Signal | Duty | 'idle0' | 'idle1' | 'idle2' | 'idle3';

/** Those who never left the grand hotel. They come with the house, so they are not counted among the new faces. */
export interface StaffVoice extends Omit<Voice, 'caught'>, Record<Signal, string> {
  /** What they are, on their card. */
  job: string;
}
export const STAFF_VOICES: Record<string, StaffVoice> = {
  'The Concierge': {
    job: 'HOTEL MANAGEMENT',
    tag: 'The hotel closed forty years ago. Nobody dared to tell him.',
    meet: 'Good evening! Do you have a reservation?',
    fight: 'Checkout was at eleven!',
    robot: 'Sir! No pets in the hotel!',
    lost: 'Leaving without paying? How very modern.',
    chat: ['Forty years without a single complaint. Also, without a single guest.', 'The pool is empty, the roof is gone, and dinner is at eight.'],
    back: 'I shall make a note of that. And then lose it.',
    hurt: "Mind the carpet! It's older than you!",
    load: 'Please hold! Your call is important to us!',
    boom: 'Compliments of the house!',
    yes: 'Splendid. Would you like a room with a ceiling?',
    no: "I'm afraid we are fully booked.",
    cross: 'This WILL be on your bill!',
    mate: 'And who carries the luggage now?',
    last: 'Please... rate... your stay...',
    won: 'Thank you for staying with us. Forever, it seems.',
    slip: 'Housekeeping! HOUSEKEEPING!',
    thaw: 'The heating will be fixed by spring. Some spring.',
    dance: 'The ballroom is CLOSED! Tell my feet!',
    look: 'Who rang? Nobody ever rings.',
    push: "I'm getting the manager! I AM the manager!",
    flank: "I'll take the service stairs!"
  },
  Bellhop: {
    job: 'HOTEL STAFF, ALL OF IT',
    tag: 'Nine years in the job. Still waiting for the first tip.',
    meet: 'Welcome! May I take your bag? I insist.',
    fight: 'Hey! No shooting before breakfast!',
    robot: 'Boss! The vacuum cleaner is back!',
    lost: 'Hello? You forgot your... everything!',
    chat: ['Somebody left this suitcase nine years ago. It hums.', 'The elevator is stuck again. So now I AM the elevator.'],
    back: "Yes, boss. Right away, boss. What's a guest?",
    hurt: 'Ow! They pay me in mints!',
    load: 'Just a moment! Wrong pocket!',
    boom: 'Your luggage is here!',
    yes: 'Great! That will be a five coin tip.',
    no: 'Sorry! House rules!',
    cross: "And you didn't even TIP!",
    mate: "Boss? Does this mean I'm the boss?",
    last: 'Tell them... I was... employee of the month...',
    won: 'Enjoy your stay! On the floor!',
    slip: 'Going down! Ground floor!',
    thaw: 'Was that my break? Do I get another one?',
    dance: 'This is not in my contract!',
    look: 'Boss? I think I saw a guest!',
    push: 'Coming up!',
    flank: 'Taking the stairs!'
  }
};

/** A machine with a job. It is no rival: it wants no loot, it wants order. */
export interface WorksVoice extends Record<Duty | 'hurt' | 'last' | 'won', string> {
  job: string;
  tag: string;
  /** To nobody, on the way round. */
  idle: [string, string, string, string];
}

/**
 * Runs the machine hall in the dam (`src/ai/foreman.ts`). The clock on its wall stopped at six, and he works until seven.
 * `hat`: he sees a lifter with a helmet, `bare`: one without, `count`: still without, `angry`: that was enough. `power`:
 * somebody has pulled the main switch, although a sign says not to, and he is glad. `vault`: somebody is at the safes.
 */
export const WORKS_VOICES: Record<string, WorksVoice> = {
  'The Foreman': {
    job: '12 TONS OF MANAGEMENT',
    tag: 'His shift ends at seven. The clock stopped at six.',
    idle: [
      "Six o'clock. Only one more hour. I can do this.",
      'Generator three. In pieces. Again. We have talked about this.',
      'Employee of the month. Me again! I did not prepare a speech.',
      'I had to let the others go. They kept breathing on the machines.'
    ],
    hat: 'A hat! Good. You must be the new one. Carry on.',
    bare: 'No hat? They hang at the gate! I made posters!',
    count: 'This is your written warning. The next one is a rocket.',
    angry: 'You are fired! And so is THIS!',
    power: 'Light! Finally, somebody who cannot read. You are hired!',
    vault: 'That is payroll! Nobody gets paid before seven!',
    stray: 'Watch it! This is my good paint!',
    hurt: 'Stop that! I am company property!',
    last: "Seven o'clock. Finally. Last one out... turns off... the light.",
    won: 'No lying down during working hours!'
  }
};

/** What is on somebody's card. Only those who belong to a place have a job. */
export const cardOf = (name: string): { tag: string; job?: string } | undefined => VOICES[name] ?? STAFF_VOICES[name] ?? WORKS_VOICES[name];

export function signal(name: string, what: Signal): string {
  if (name === 'Goran') return { look: 'Mmf? (He heard something.)', push: 'Mmf mmf! (He is coming.)', flank: 'Mmmf! (He is going round.)' }[what];
  const n = Object.keys(VOICES).indexOf(name) + 1;
  return what === 'look' ? LOOK[n % 4] : what === 'push' ? PUSH[(n >> 1) % 4] : FLANK[(n >> 2) % 4];
}

/** What the people of Cresta say to the player. */
export interface TownVoice {
  hello: string[];
  /** They hand over the pay for a job. */
  paid: string[];
  /** The player is back, or was carried back. */
  alive: string[];
  lost: string[];
}

export const TOWN_VOICES: Record<string, TownVoice> = {
  Odile: {
    hello: [
      'Shh! Two Skitters are breaking up on channel four.',
      "The robots have a radio show now. It's better than ours.",
      'I drew you a map. The wet bit is coffee.',
      'If it beeps, run. If it stops beeping, run faster.',
      'The Bulwark hums when it thinks nobody is listening.',
      'I know where every robot sleeps. That came out wrong.'
    ],
    paid: ["Your pay. Don't spend it all on socks. Buy SOME socks.", 'Good work! I only bet a little against you.', "Here. It's warm because I sat on it."],
    alive: ["They're back! Pay up, Bram!", 'I heard it all on the radio! You scream a lot!'],
    lost: ['I turned the radio off before the sad bit.', 'The robots are having a party. You were the cake.']
  },
  Bram: {
    hello: [
      "Every gun here has a name. That one's called Don't Touch.",
      "Thirty years, ten fingers. That's how you know I'm good.",
      "This vest stops bullets. It can't stop stupid. I'm working on it.",
      'You brought it back with a dent! I raised it from a barrel!',
      "It's not a weapon. It ends conversations.",
      "Bring me a shiny bolt and I'll pretend to like you."
    ],
    paid: ['There. Count it. I counted it twice, and cried.', "Good job. That's all the love I have for today.", "Don't tell anybody I'm nice."],
    alive: ["I said you'd make it. I said probably.", "You're alive! Is my gun alive?"],
    lost: ['You lost my gun. Also, welcome back.', "I'll build you a new one. And a bigger helmet."]
  },
  'Dr. Seva': {
    hello: [
      'You again. Same leg?',
      'As your doctor, I recommend not being shot.',
      'Take two of these and duck.',
      "I'm out of plain bandages. This one has little ducks on it.",
      "Laughter is the best medicine. For bleeding, it's pressure.",
      "Good news: you'll live. Bad news: you'll go back down there."
    ],
    paid: ['Your pay. I took out a little for the bandages. And the screaming.', 'Thank you. Nobody died. My favorite kind of day.', 'Here. Spend it on something without bullets.'],
    alive: ['Two arms, two legs, one head. Perfect score!', "Nobody to sew up? I'm going home early!"],
    lost: ['Good morning! You died a little. Walk it off.', 'I put everything back. There was one piece left over.']
  }
};

/** What the circus round the station says: `src/engine/troupe.ts`. */
export interface TroupeVoice {
  /** The player taps them: one after the other. */
  poke: string[];
  /** To nobody in particular. */
  idle: string[];
  /** The lifter turns round to them. */
  turn?: string[];
  /** While they throw whoever came home alive. */
  alive: string[];
  /** To whoever had to be carried home. */
  lost: string[];
}

export const TROUPE_VOICES: Record<string, TroupeVoice> = {
  Lupe: {
    poke: [
      'Ladies and gentlemen! And you!',
      'We missed the last lift by four minutes. That was spring.',
      'Tonight, live on stage: somebody comes back alive! Maybe!',
      'I used to tame lions. Now I tame Henk.',
      "Please don't poke the artists. Arvid bruises like a peach.",
      'You again! Front row! Fine, one more trick. Ta-da!'
    ],
    idle: ['Step right up! Step right... nobody? Same as yesterday, then.', 'And now: one man, one crate, and no plan at all!', 'Thank you! Please hold your applause! ... They are holding it.'],
    alive: ['Ladies and gentlemen... STILL ALIVE!', 'The brave! The bold! The slightly smelly! Our LIFTER!'],
    lost: ['The show goes on! You may lie down.', 'Ten points for the fall. Two for the landing.']
  },
  Arvid: {
    poke: [
      'Nobody told me where to put it. That was in March.',
      "It's not heavy. It's just lonely.",
      "I don't know what's inside. We don't talk about it.",
      'If I put it down... who am I?',
      'I once held up the whole tent. Nobody said stop.',
      'You look very light. I mean that as a compliment.'
    ],
    idle: ['Big crate. Big man. Coming through.', "There and back. There and back. I'm seeing the world.", "Left foot. Right foot. Left foot. I've got this."],
    alive: ['You got heavier! I like it!', 'I put the crate down for this!'],
    lost: ["I carried you home. You snore when you're dead.", "You're much lighter without your things. Bright side!"]
  },
  Henk: {
    poke: [
      'Sandwich? What sandwich?',
      'I found it on the ground. In your bag. On the ground.',
      "It's evidence. I'm hiding it. In my stomach.",
      "You forgot the mustard. I'm not angry. Just disappointed.",
      "I'm the human cannonball! Nobody ever brings a cannon.",
      "It's mostly salad. The salad is mostly ham."
    ],
    turn: ['Hi! Lovely weather! No sandwich!', 'What? This is just how I sit.', "There's nothing behind me. Please don't look behind me.", 'I can hear you looking.'],
    idle: ["Mmm. Tastes like somebody else's lunch.", 'One last bite. And one after that. And then the last one.', 'Whoever lost this had wonderful taste.'],
    alive: ['Welcome home! I ate nothing! Nothing at all!', "You're early! I mean, hooray!"],
    lost: ['You died? So nobody is looking for this sandwich?', 'I said a few words at your funeral. With my mouth full.']
  },
  Grandma: {
    poke: [
      'Did you bring me a microwave?',
      "I only ever dropped one, dear. That's the lake now.",
      'Stand up straight, dear. Bigger target, but much prettier.',
      'I packed you a snack. If it ticks, throw it.',
      "Robots don't scare me, dear. I raised YOU.",
      'Wear a scarf! Bullets are one thing. A cold is another.'
    ],
    idle: ["Can't talk, dear. I'm lit.", 'One for the Bulwark. One for the Mauler. One for Henk.', "Other people knit. Knitting doesn't go boom."],
    alive: ["That's MY lifter! Higher! I want to hear screaming!", "You're home! Where's my microwave?"],
    lost: ['Who did this? I need a name. And a match.', 'Dead again? In THAT shirt?']
  },
  Kit: {
    poke: [
      'The toaster is fine. The toast is furious.',
      "I don't fix things. I make them exciting.",
      'It used to make breakfast. Now it has opinions.',
      'I also repaired the lift! Have a lovely trip!',
      "Stand back. No, further. No, that's its favorite distance.",
      'Red wire, blue wire, spaghetti. Where did my lunch go?'
    ],
    idle: ['Fire in the bread hole!', 'Easy now. Good toaster. Nice toaster. DUCK!', 'This time it will work. Everybody hide.'],
    alive: ["You're alive! So the brakes DID work!", 'Somebody else flying through the air! Finally!'],
    lost: ["You stopped working? Hold still. I'll hit the side.", 'I can fix you! I have tape! SO much tape!']
  }
};

/** The names of the three, by which the save and the jobs know them. */
export const TOWNSFOLK: Record<TraderId, string> = { shani: 'Odile', vittore: 'Bram', dottore: 'Dr. Seva' };

/** Somebody says something: who, and the line by the name it is recorded under. */
export type Said = [string, string];

/**
 * Who has a word for the player when a raid is over, and who answers. The town and the circus take turns.
 * `mourn`: only when the player's own gun is gone.
 */
export const WELCOMES: Record<'alive' | 'lost' | 'mourn', Said[][]> = {
  alive: [
    [['Lupe', 'alive0']],
    [
      ['Odile', 'alive0'],
      ['Bram', 'alive0']
    ],
    [['Arvid', 'alive0']],
    [['Dr. Seva', 'alive0']],
    [['Grandma', 'alive1']],
    [['Bram', 'alive1']],
    [['Kit', 'alive0']],
    [['Odile', 'alive1']],
    [['Henk', 'alive1']],
    [['Lupe', 'alive1']],
    [['Grandma', 'alive0']],
    [['Dr. Seva', 'alive1']],
    [['Kit', 'alive1']],
    [['Henk', 'alive0']],
    [['Arvid', 'alive1']]
  ],
  lost: [
    [['Grandma', 'lost0']],
    [['Dr. Seva', 'lost0']],
    [['Henk', 'lost0']],
    [['Odile', 'lost0']],
    [['Arvid', 'lost0']],
    [['Kit', 'lost0']],
    [['Odile', 'lost1']],
    [['Lupe', 'lost0']],
    [['Dr. Seva', 'lost1']],
    [['Grandma', 'lost1']],
    [['Henk', 'lost1']],
    [['Arvid', 'lost1']],
    [['Kit', 'lost1']],
    [['Lupe', 'lost1']]
  ],
  mourn: [[['Bram', 'lost0']], [['Bram', 'lost1']]]
};

/** Every line somebody has, by the name it is recorded under. */
export function script(name: string): Record<string, string> {
  const out: Record<string, string> = {};
  const all: object = VOICES[name] ? { ...VOICES[name], look: signal(name, 'look'), push: signal(name, 'push'), flank: signal(name, 'flank') } : STAFF_VOICES[name] ?? WORKS_VOICES[name] ?? TOWN_VOICES[name] ?? TROUPE_VOICES[name] ?? {};
  for (const [id, text] of Object.entries(all)) {
    if (id === 'tag' || id === 'job') continue;
    if (typeof text === 'string') out[id] = text;
    else (text as string[]).forEach((t, i) => (out[`${id}${i}`] = t));
  }
  return out;
}
