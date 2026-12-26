import type { Needs } from '../systems/needs';

/** Who asks for something: people by the name they have in `config/lines.ts`, or the dog. */
export type Asker = 'Odile' | 'Bram' | 'Dr. Seva' | 'Grandma' | 'Lupe' | 'Henk' | 'Arvid' | 'Kit' | 'dog';

/** Somebody in the base wants something out of the valley. */
export interface Errand {
  id: string;
  who: Asker;
  title: string;
  /** What they say about it, and once they have it. */
  note: string;
  thanks: string;
  needs: Needs;
  /** From which level of the player on. */
  level: number;
  /** What there is for it besides tokens and experience: a piece of gear by its key, and how many of it. */
  gift?: string;
  n?: number;
}

const ask = (id: string, who: Asker, level: number, needs: Needs, title: string, note: string, thanks: string, gift?: string, n = 1): Errand => ({ id, who, level, needs, title, note, thanks, gift, n });

/** Everything that somebody can ask for. What it pays is worked out from what the things are worth: `systems/errands.ts`. */
export const ERRANDS: Errand[] = [
  ask('soap', 'Grandma', 1, [['guest_soap', 2]], 'SOMETHING FOR HENK', 'It is for Henk, dear. Do not tell him what it is. He will run.', 'We will need a rope, too.'),
  ask('beans', 'Grandma', 1, [['seed_tin', 3]], 'MORE BEANS', 'The pot is down to its last forty portions. I can hear it getting nervous.', 'Now open a window, dear. All of them.'),
  ask('shine', 'Grandma', 2, [['silver_set', 1]], 'THE GOOD SPOONS', 'Guests are coming on Sunday. Nobody we like, so it has to look expensive.', 'I will count them. Before and after.'),
  ask('clock', 'Grandma', 4, [['cuckoo_clock', 1]], 'A QUIETER HUSBAND', 'My late husband shouted every hour, too. I sleep badly without it.', 'It even looks like him.', 'mag:lunch'),
  ask('fork', 'Grandma', 3, [['fondue_fork', 2]], 'TWO MORE FORKS', 'Whoever drops their bread does the dishes. I want more people at that table, dear. I want a lot more.', 'You are invited. Wear gloves.'),

  ask('valves', 'Odile', 1, [['radio_valve', 2]], 'GLOWING THINGS', 'The robots have changed their station. I think it is because of my singing.', 'Oh good. Now they can hear me again.', 'ammo:emp_ion'),
  ask('memo', 'Odile', 1, [['safety_memo', 2]], 'BEDTIME READING', 'I read safety memos on the air at night. The machines stop and listen. One of them cried oil.', 'Chapter nine: ladders! This will be a big night.'),
  ask('map', 'Odile', 2, [['survey_map', 1]], 'WHERE EVERYTHING WAS', 'My map has a coffee ring on it. For two weeks I have sent people to a round lake that does not exist.', 'So THAT is where the toilets were.', 'gadget:duck'),
  ask('tape', 'Odile', 5, [['orbital_blackbox', 1]], 'THE BIG TAPE', 'It says where the next ones come down. I would like to know if I should wash my hair.', 'Thursday. On Henk. Do not tell him.', 'pack:kettle'),
  ask('ticket', 'Odile', 4, [['train_ticket', 1]], 'ONE WAY, PLEASE', 'I only want to look at it. I have been leaving for eleven years.', 'I will go tomorrow. I say that every day, and it is lovely.', 'optic:orb'),

  ask('clamps', 'Bram', 1, [['cable_clamp', 3]], 'BEFORE ANYBODY LOOKS UP', 'You know the cable you ride on? Do not look at it today. Bring me these and look at it tomorrow.', 'Good. You can look up now. Slowly.', 'barrel:compact'),
  ask('weave', 'Bram', 2, [['polymer_plates', 1]], 'A VEST FOR MY MOTHER', 'She is ninety and wants to go down with you. I can not stop her. I can only dress her.', 'She says it makes her look fat. She will wear it anyway.', 'gadget:duck'),
  ask('baffles', 'Bram', 3, [['suppressor_baffle', 1]], 'THE LOUD NEIGHBOR', 'Not for a gun. For Lupe. She practices at six in the morning.', 'It fits her trumpet perfectly. Tell nobody.', 'ammo:ap_m'),
  ask('prism', 'Bram', 4, [['optic_prism', 1]], 'MY EYES', 'I have built rifles for thirty years, and for five of them I have been guessing.', 'So that is what my thumb looks like. Disgusting.', 'optic:scope4x'),
  ask('chrono', 'Bram', 4, [['gold_chronograph', 1]], 'ELEVEN MINUTES', 'I want to be late in style.', 'I have to go. I had to go eleven minutes ago.', 'mag:pig'),

  ask('pills', 'Dr. Seva', 1, [['field_dressing', 2]], 'THE USUAL', 'Somebody in this house walks into doors. I name no names. Henk.', 'He has already found another door.'),
  ask('expired', 'Dr. Seva', 2, [['antibiotics', 2]], 'ONLY A LITTLE EXPIRED', 'Six months past their date. So is most of the valley.', 'One a day. If you turn blue, that is the good color.', 'ammo:hp_flesh', 3),
  ask('vial', 'Dr. Seva', 3, [['isotope_vial', 1]], 'IT GLOWS, SO IT WORKS', 'Medicine that glows is twice as good. I have no study about that. I have a feeling.', 'Look, my hand! No, do not look for long.'),
  ask('perfume', 'Dr. Seva', 3, [['perfume', 1]], 'AGAINST THE SMELL', 'The waiting room smells of Henk. I have tried soap, fire, and moving the waiting room.', 'Now it smells of Henk at a wedding.', 'gadget:duck'),
  ask('hand', 'Dr. Seva', 3, [['mannequin_hand', 1]], 'A SPARE HAND', 'Do not ask who it is for. They will wave at you.', 'It fits! Left, right, who counts.'),

  ask('stage', 'Lupe', 1, [['lamp_oil', 1]], 'LIGHTS!', 'My act is called The Woman In The Dark. It should be called something else by Friday.', 'Now they can see it. That was a mistake.'),
  ask('boot', 'Lupe', 2, [['odd_shoe', 2]], 'TWO LEFT FEET', 'Two left shoes, please. I have found a dance partner, and he is honest about it.', 'We go round in circles. It is very romantic.', 'gadget:duck'),
  ask('tin', 'Lupe', 4, [['tin_robot', 1]], 'A NEW PARTNER', 'Small, shiny, never steps on my toes, and I can wind him up. I have dated worse.', 'He walked out on me. With my hat.', 'barrel:trombone'),
  ask('reel', 'Lupe', 4, [['film_reel', 1]], 'HOW DOES IT END?', 'I saw "Hearts of Tin" eleven times. The power failed eleven times. DOES HE KISS THE TOASTER?', 'HE DOES! HE KISSES THE TOASTER!', 'gadget:disco'),

  ask('lunch', 'Henk', 1, [['lunch_box', 1]], 'NOT A SANDWICH', 'I have lost something. It is square, it is mine, and it is not a sandwich.', 'My sandwich! I mean, my important papers.'),
  ask('corn', 'Henk', 1, [['popcorn', 2]], 'FOR THE SHOW', 'Grandma and the doctor are about to argue over who owns the good chair. I want to be ready.', 'Shhh. It starts.'),
  ask('memory', 'Henk', 3, [['crew_photo', 1]], 'EMPLOYEE OF THE MONTH', 'I need the frame. The turbine can stay out of it. It will be ME.', 'Look at that handsome devil. And at the bit of turbine.', 'mag:mag30'),
  ask('gold', 'Henk', 5, [['gold_bar', 1]], 'JUST TO HOLD IT', 'I will give it back. I say that now, and I will say it again from the train.', 'I love you. I was talking to the bar.', 'barrel:corkscrew'),
  ask('badge', 'Henk', 3, [['police_badge', 1]], 'THE LAW', 'With a badge, sweeping is an arrest.', 'You have the right to remain dusty!', 'ammo:hp_flesh', 3),

  ask('key', 'Arvid', 1, [['room_key', 1]], 'ROOM 407', 'I have carried a suitcase to room 407 since the war. Nobody told me that the room fell off.', 'Finally I can put it down. No. No, it is part of me now.'),
  ask('whistle', 'Arvid', 2, [['foreman_whistle', 1]], 'OUT OF THE WAY', 'People stand where I walk. I am too polite to say it, and too heavy to stop.', 'TWEEEET! Sorry. Sorry! TWEEEET!', 'gadget:duck'),
  ask('book', 'Arvid', 2, [['guest_book', 1]], 'A BAD REVIEW', 'I wrote one star for that hotel. I want to see if they answered.', '"We value your feedback. Please leave the bed here." Never.', 'helmet:crag'),
  ask('watch', 'Arvid', 5, [['station_watch', 1]], 'WHEN IS MY TRAIN?', 'I have waited on that platform for a very long time. I should have looked at a clock.', 'It left. It left in spring. Which spring?', 'muzzle:cosy'),

  ask('coil', 'Kit', 1, [['copper_coil', 2]], 'IT ONLY NEEDS WIRE', 'I have nearly fixed the coffee machine. It nearly flies.', 'It flies. Coffee is now upstairs.'),
  ask('servo', 'Kit', 2, [['servo_pair', 1]], 'FOR THE DOOR', 'The door should open by itself. Politely this time. We do not talk about last time.', 'It opens! It bows! It has bitten Henk!', 'gadget:duck'),
  ask('ion', 'Kit', 3, [['ion_battery', 1], ['cable_clamp', 1]], 'A KETTLE FOR A YEAR', 'One pack boils a kettle for a year. I want to boil it for one second.', 'Good news: tea. Bad news: roof.', 'muzzle:loud'),
  ask('eye', 'Kit', 4, [['warden_eye', 1]], 'IT WATCHES THE FRIDGE', 'Somebody eats our cheese at night. I want to know who, and I want to know their calories.', 'It is everybody. It is EVERYBODY.', 'optic:seats'),
  ask('heart', 'Kit', 6, [['leaper_gyro_core', 1]], 'A TABLE THAT LEANS', 'With a Mauler heart in it our table could go round corners. Do you see? Nobody else sees.', 'Dinner is in the valley now. Look at it GO!', 'mag:jack'),

  ask('shoe', 'dog', 1, [['odd_shoe', 1]], 'WOOF', 'Woof. (Grandma says: something to chew. Left ones taste better.)', 'Woof! (Grandma says: thank you. Also, that was not a shoe any more after four seconds.)'),
  ask('cheese', 'dog', 3, [['festival_cheese', 1]], 'WOOF. WOOF!', 'Woof. (Grandma says: this is about cheese. It is always about cheese.)', 'WOOF! (Grandma says: do not go in there for a while.)', 'gadget:duck', 2),
  ask('bell', 'dog', 2, [['hotel_bell', 1]], 'WOOF?', 'Woof? (Grandma says: a bell to ring for dinner. We will regret this.)', 'Ding. Ding. Ding. Ding. Ding. Ding.'),
  ask('robe', 'dog', 1, [['bathrobe', 1]], 'WOOOOF', 'Wooof. (Grandma says: something soft for the basket. With a monogram, if you please.)', 'Woof. (Grandma says: the initials do not fit, but the dog does.)')
];
