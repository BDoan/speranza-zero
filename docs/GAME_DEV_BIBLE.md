# Game bible

How Last Lift Out works, and why. Numbers here are the starting values; the code is the truth
(`src/config/tuning.ts`, `src/ai/wardens.ts`, `src/systems/armory.ts`).

## 1. The promise

One raid takes three to twelve minutes on a phone and tells a small story: you wanted one more case, somebody heard you,
and the lift came ten seconds too late. Three rules follow from that.

1. **Fair before hard.** Nothing hits without a warning you can see and hear. Every death has a reason the player can name.
2. **The valley lives without you.** Wardens and rivals fight each other. A player who watches can use that.
3. **Losing hurts a little, never for long.** Own gear is lost, the free kit is always there, and going down again is one tap.

## 2. The world

- **Cresta**: the town on the mountain. Grey stone, warm windows, a lift station with enamel signs.
- **The base**: the old top station of the cableway, 68 metres above the valley. A hearth, Bram's workshop, Odile's radio, the sick bay, Grandma's kitchen, a bed in the loft, and a terrace with the
  circus and a telescope on it. A dog lives there.
- **Stillwater Dam**: the valley. The dam, a broken road bridge, the turbine hall, the relay house, a hamlet, a container
  yard, solar panels, pines and three lift stations.
- **The Grand Hotel Acquaferma**: seven floors on the west side of the valley, all of them open. See below.
- **The machine hall**: inside the dam, behind the two orange gates, with the lake over its ceiling. See below.
- **Stillwater**: the town below the station, in the middle of its 87th cheese festival. See below.
- **Lifters**: people who ride down for a living. You are one. So are your rivals.
- **Wardens**: machines that once guarded the dam and still do. White shells over dark joints, orange where they are
  dangerous. They speak in tones: a rising one means "I saw something".
- **People at home**: Odile (radio and maps), Bram (guns and vests), Dr. Seva (medicine). They have a voice and an opinion: about you, about
  your pay, and about how the raid went.
- **Money**: lift tokens.

The look: late afternoon sun, concrete and rust, teal and orange paint on everything that belongs to the lift, so that
the way home can be seen from everywhere. Menus belong to the cable railway: night-dark glass, cream letters, wide
headings, orange for whatever you do next, and the double stripe from the side of the cabin.

**The Grand Hotel** is a place of its own: a hall five storeys high under a glass roof, grand stairs, a ballroom, a bar, a kitchen,
two suites and a garden on the roof with an empty pool. A corner has fallen off, so one can look into its rooms from outside, and
climb in over the rubble. Every floor has its own light, its own story and its own company:

| Floor | What happened there | Who is there now |
| :--- | :--- | :--- |
| Lobby and gallery | The guests left in a hurry | Changes each raid: a sleeping Mauler, a Wrecker with Skitters, two lifters on the gallery, or it only seems empty |
| 1, the camp | Lifters have settled in | Two sit over a map and see nothing but their cards, a third stands guard (from level 2), a fourth makes the rounds (from level 5). Now and then they are friendly |
| 2, burnt out | It still burns | A Cinder, two from level 4, and Skitters. Fires hurt whoever stands in them |
| 3, the nest | Machines have carried scrap together | Six to nine Skitters, asleep. Tread softly |
| 4, the suites | The best rooms | **The Concierge**, who has not noticed that everybody left, and his **Bellhop** |
| Roof garden | Vines, a pool, the big red letters | One Shrike, two from level 3. They can be seen from the lift |

- The higher, the better the things and the worse the company. Three safes, seven wardrobes, a fridge and a locker can be opened,
  next to 19 cases. Eight things are only found here, from guest soap to a gold bar, and the ledger only on the Concierge himself.
- Those who live there come in one after the other while the player walks towards the house, always out of sight.
- The fire stairs outside and the rubble at the fallen corner are other ways in, and faster ways out.

**The machine hall** has been dark since the crew left. Four generators as large as houses, one of them in pieces, a crane, red lamps, round
windows in the ceiling with the lake behind them, and something large that swims by now and then. In the control room, over a desk with far
too many buttons, hangs the main switch, and a sign that says not to pull it. Whoever pulls it anyway:

| Seconds later | What happens |
| ---: | :--- |
| 1 to 5 | The lamps under the ceiling go on one after the other, from the control room to the far end |
| 3 | The three generators start to turn |
| 5 | The horn calls to work |
| 7 | The Foreman sees that somebody has finally paid the bill. He is a friend for the rest of the shift |
| 9 | The strong room opens. The freight lift runs, and so does **lift 4**, up on the road on the dam |
| 11 | The first machine drops out of its cradle, and then one every second or so |

- **Before the switch** it is a place for careful people: Skitters asleep in the scrap, two lifters round a fire at the east gate, and things to
  find in the crew's rooms. Big machines stand in the dark behind the generators, and do nothing. Yet.
- **The Foreman**, 4,600 health, walks up and down between the generators. He looks at heads: whoever wears a helmet, any helmet, is part of the
  crew. A bare head gets 11 seconds. Hard hats hang on three racks, for nothing: the control room, the west gate, the east gate. He forgives a
  few stray shots, but not a robbery: open anything in the strong room, and the bell rings.
- **When he falls**, the clock over the hall, which has shown six all these years, moves on to seven. Lights out, the horn, and they come back: the
  shift is over. What he leaves is his whistle.
- **Generator three** hangs on the crane in pieces, over the hole in the floor where it belongs: 40 tons of copper on an old hook. Five bullets or
  any blast at the hook, and it lurches, holds for a second and comes down through the hall into the turbine. Whoever is in the cellar
  underneath does not get up again. The lamps flicker, three machines wake up, and The Foreman has seen it before.
- **The strong room**: three safes and the last bulb of the good kind. Six things are only found in the hall, from a lunch box to a photo of the
  crew.
- **Ways up**: the stair tower goes from the hall to the road in ten flights, and the freight lift takes 12 seconds, with music. Ways out: both gates, a
  door in the face of the dam with stairs down to the valley, and lift 4.

**The town of Stillwater** lies behind the station, six metres lower. They were just celebrating their 87th cheese festival, NOBODY LEAVES HUNGRY, and nobody has left since. Garlands
hang over the streets, the market stands where it stood, and on the square is the largest fondue pot in the world. One can climb into it, by a stairway, for the secret recipe.

- **Ways down**: the stairs beside the station, the old ramp in the west, and the bridge in the east. Ways home: lift 3, lift 5 at the far end, behind the railway, and the night train.
- **To walk into**: the bakery LOAF & ORDER, the shoe shop SOLE SURVIVOR, the police station, whose only prisoner is a cow, the CAFÉ AU REVOIR, a toy shop, half a house, the
  signal box, a goods shed, and a courtyard with stairs up to a flat roof. The big buildings have their shutters down, all but two: the cinema LUX and the department store.

| Toy | What it does |
| :--- | :--- |
| **The one-ton cheese** | The grand prize stands at the top of the ramp, held by a wedge. Kick the wedge away, and it rolls along Wall Street: over machines, over rivals, over a parked car, over the player. It ends in the wheel of the mill, which then has something to grind again, and what is left is the first prize |
| **The church bell** | Shoot it, and every machine within 62 m stands there with ringing ears for almost five seconds |
| **The cow at the drums** | SOUNDCHECK: two rounds of a polka, and everybody within 24 m dances. Whoever dances does not shoot |
| **The night train** | It runs through town in its sleep, every one to one and a half minutes, snores, and flattens whatever stands on the rails. The red lever in the signal box makes it stop at platform 1 for 24 seconds. There is luggage in the sleeping car, and whoever stays inside goes home with it |

| Who | What they are busy with |
| :--- | :--- |
| Three or four machines in a queue | They wait for Black Friday, behind the mannequins that have been there longer. One may walk past, one may stand in line. NOBODY JUMPS THE QUEUE |
| The fans before the stage | They look at the cow |
| A Wrecker on platform 1 | It waits for its train |
| A Mauler beside the fondue | Sleeps. It has eaten too much |
| A Shrike round the church tower, a Cinder under a bridge, Skitters in the canal and on the tracks | The usual |
| A Bulwark behind the cheese works (from level 3) | Guards the recipe |
| Rivals on the courtyard's roof and in the goods shed | They have come for the same things as you |

**The cinema LUX** has a lobby, stalls, a balcony and a projection room. An audience of machines watches HEARTS OF TIN, a love story between a robot and a toaster, and sees nothing else: walk past them, but not through the beam.

| What one does | What the audience does |
| :--- | :--- |
| Stands in the light | One's shadow is on the screen. DOWN IN FRONT! After 6.5 seconds they get up |
| Puts on the film about the giant magnet | Runs out, and comes back when it is over |
| Puts on THE MAYOR'S HOLIDAY, in slides | Falls asleep |

**The department store GALERIE STILLWATER** has three floors round a hall with a glass dome: fashion and perfume, home and toys, beds. It is dark, and its machines sleep in the beds that are for sale. One gets in through a broken window or the goods gate.

| What one does | What happens |
| :--- | :--- |
| Pulls the switch BLACK FRIDAY in the manager's office on the top floor | Lamps, music, moving stairs, and the great door opens. The queue storms in, the beds empty, and everybody gathers round the last microwave under the dome. They care for nothing else |
| Grabs the microwave | It is worth 4,600 tokens. They all saw who took it |
| Jumps from an upper floor onto the heap of mattresses | BOING! No harm done |
| Turns the back on a mannequin | It comes closer. HELLO |
| Shoots at Lisl, the balloon cow under the dome | She flies round the hall until the air is out |
| Wakes up the Mauler in the emperor's bed | The springs throw it out |
| Stops the film | Wants to know who that was |
| Switches the popcorn machine off | It does not like that, and goes through the roof |

Fifteen things are only found in the town, from a bag of popcorn to the one microwave that nobody had ever found.

All names the player reads are in `src/config/names.ts`. Names from other games are not used. Ids inside the code and in
saves (`leaper_gyro_core`, `shani`, `arcKills`) are from the first version and stay, so that old saves load.

## 3. A raid

1. **Down** (about 20 s): the ride shows the valley and how the weather is. Look around, nothing can happen yet. Which lift it is differs from raid to raid: 1, 2, 3 or 5. Nobody waits at the doors, and for 25 seconds nobody
   notices who has come, unless they walk off or shoot. The first hits are weaker.
2. **Search**: cases, supply pods and what falls out of machines. Pods are marked and hold the best things.
3. **Trouble**: some groups are there from the start, others are sent. After a fight the director waits about 22 seconds
   before it sends the next one, and never while the player already has more than three enemies close by.
4. **The lift**: every lift takes you home except the one you came with. The one on top of the dam needs the main switch. Pull
   the lever and the cabin needs 19 seconds. The siren tells everybody. It stays for 42 seconds, and its doors need 3.5 seconds to close.
5. **Up**: 6.5 seconds after the cabin leaves the ground the raid is won. The view turns to the valley, and Cresta lets off
   fireworks over it.

A raid lasts 12 minutes at most. With 75 seconds left all lifts that have power come down one last time. Who is not on one stays.

**Between raids.** No menu is a page of its own: each one is a place in the valley that the camera goes to, with the words
beside it.

- **Title**: a cabin with your lifter in it rides down the rope into the valley. A tap lets the camera fly after it, past
  the pylon and through the station.
- **RAID**: your lifter beside the crate. Weather, free kit or own gear, peaceful lifters, GO DOWN.
- **GEAR**: your gun on the crate, or your lifter while you pick what to wear. What you touch is on them at once. CLOTHES is a closet with
  what everybody has left you whom you caught (chapter 4), and a button for those who cannot make up their mind.
- **STASH**: the grid, what a thing is worth and to whom. What you choose stands large on a plate, with who pays the most for it. Beside
  it, as a second view of the same page, lies Grandma's album.
- **BASE**: a walk about the house. Left thumb walks, right thumb looks, and whatever one stands in front of offers a button: talk to Odile, Bram, Dr. Seva, Grandma and the circus, open the workbench,
  the stash, the wardrobe, the album or the kitchen, look at the board with what can be built, look through the telescope, take a nap (which helps nobody). The door plates above lead to the same people and places with one tap.
- **The dog** follows, sits down, scratches itself, falls asleep when nothing happens, and is beside itself when one comes home. It can be petted, brings back a ball, and knows SIT, DOWN, ROLL, BEG and
  SPEAK. St. Bernard, Bernese, Golden Retriever, Husky, Corgi or Dachshund, with any name. It can not be lost, bought or hurt.
- **BOARD**: two sides, TASKS and BUILD. **TASKS**: three people at a time want something from the valley, four from level 4 on, and one of them can be the dog (Grandma translates). They pay about 1.6 times what the things
  are worth, or half of it and a piece of gear, and experience. What they want is marked in the valley like something starred. NOT NOW costs nothing, and after the next raid somebody else has an idea. Every fifth favor brings a present
  from everybody: a part or a gadget worth 2,600 to 6,500 tokens, one the player does not have if possible.
- **BUILD**: six parts of the house grow with what comes home from the valley, and the furniture stands there afterwards. The stash gets
  more shelves (48, 64, 80, 96 places), the workbench makes stranger things, the sick bay fills up medicine for half and then for nothing, a dog
  with a kennel digs something up during every raid, Grandma's kitchen has more on the menu, and Odile's radio brings lifts sooner and
  hears shut cases, then steps, through walls (14 m). All of it: `src/config/works.ts`.
- **The workbench** has 83 recipes (`src/config/recipes.ts`): guns, parts, things to wear, rounds and things to throw, and Dr. Seva makes medicine.
  What is made costs about two thirds of what the shop takes, counting what its parts would have sold for.
- **Meals**: one dish before a raid, it lasts for that raid. Famous Beans turn rolls into leaps. Everybody hears why. Eight dishes in `src/config/meals.ts`.
- **Stars**: up to four plans can be starred. What they still need carries a star in every case, on the ground and on the shelf, and SELL ALL leaves it alone.
- **Full shelves**: what finds no place lies on the floor of the stash. On the way down Henk sweeps it up and sells it for half. He thinks that is generous.
- **Settings**: the cog in the corner.

The bar below is a cable with a small cabin that rides to the page you are on. GO DOWN shuts the orange doors of the cabin
over the whole screen, the metres count down from 2,140, and the doors open on the ride, which counts on to 1,480. The same
doors bring you home. After a raid the town stands there to greet you, or your crate stands there without you. The page beside it begins
with the best thing you brought, large, with turning rays behind it if it is rare. All the rest stands on a shelf below: tap a thing, and it
tells you about itself. What was sold on the way in carries a stamp. Whoever stayed below sees what is still safe in the pocket.

**The post** comes with it, if anything broke down there. The Grand Hotel sends a bill on good paper, typed by the Bellhop. The Stillwater Power
Company sends Form 88. The town writes about its cars, its lamp posts and the bus. Each of them lists what is gone and what it was worth, adds
what is still open from all the letters before, and gets less polite each time: YOUR BILL, A FRIENDLY REMINDER, FINAL FINAL REMINDER, OUR LAWYER
HAS QUIT. The one thing to do with a letter is to tear it up. There is a pink copy under it, and a yellow one under that. None of it ever costs a
token, but the sum is never forgotten.

**Grandma's album** remembers everything you have ever carried home, whether you sold it or not. Each thing is a sticker, on the colour of how
rare it is; what you never had is a dark shape with a few words in Grandma's handwriting about where to look. There are seven pages of things: the hotel, the
dam, the machines, the old valley, Main Street, the last festival, and her shopping list. A new thing is slapped onto its place while you watch, and teaches
you something (40 to 320 experience). A full page pays tokens once and gives you a name that stands beside your level: TOWEL THIEF, DAM GOOD LIFTER,
HEARTBREAKER, TRASH ROYALTY, WINDOW SHOPPER, BIG CHEESE, ERRAND HERO. A microwave stands on the list as well. There is only one, at the doors of the department store of the
town, and a line of robots has been waiting for it since that Friday. Bring it home, and Grandma thanks you in writing. In the valley, whatever
is not in the album yet carries a small NEW, so that a tin of seeds can be worth more to you than a gold bar.

**The Neighbors** is its last page, and it is about people. Everybody you have met shows their face there, and everybody you have caught at what they do when
nobody is looking shows that, too. Tap one of them, and they stand in front of the station and do it. Tap them there, and they get the same fright as
in the valley. WEAR IT puts their clothes on your lifter, right there. Whoever you never met is a shadow with its arms crossed. Grandma has
something to say about all of them, and a prize for whoever has caught all 48: 20,000 tokens and the name NOSY NEIGHBOR.

**From close up**: tap the picture of a thing, in the album, in the stash or after a raid, and it fills the screen under a lamp. It leans the way your
finger or the mouse pushes it, and one can read what is written on it. A swipe to the side goes on to the next one, a swipe down puts it away.

## 4. Fighting

- **Senses** (`src/ai/senses.ts`): sight is a cone with range and a time to notice, shorter when you run, longer when you
  crouch or stand in shade. Hearing knows shots, steps, breaking things and lifts, with walls in between. States are
  calm, curious, searching, fighting. A yellow arrow shows who is getting curious, a red one who is after you.
- **Warnings**: every attack is announced by its own sound and light, the heavy ones also by a ring on the ground.
- **Damage**: the shield takes hits first and comes back by itself after a while; then the vest takes its share, then health.
  A hard hit can cause bleeding, a slowed leg or an unsteady arm. HEAL uses the right thing first, one button for all.
- **Rolling** avoids what touches the ground and puts out fire.
- **Over things**: run or roll against a low wall, a fence, a sofa or a ledge up to 1.3 m, and the lifter dives over it.
- **Edges**: whoever walks stops at a drop that would hurt. Running or rolling goes over it. Falls hurt from 3.7 m on,
  and a fall of four storeys kills. Rolling when the feet touch the ground takes half of it.
- **Blasts** throw whoever stands near into the air: people and light machines far, heavy ones hardly. Walls hold them off,
  the plates of the big machines do not.
- **Aim help** (`src/combat/aimAssist.ts`): slows the thumb over a target, follows it a little, turns to it when AIM is
  tapped and bends bullets by up to 1.6 degrees. Auto-fire shoots while the sight is on an enemy.

| Warden | Health | What it does | What to do |
| :--- | ---: | :--- | :--- |
| Skitter | 78 | Runs in packs, leaps with a burst at the end | Shoot early, roll through |
| Shrike | 290 | Hovers, aims with a light, fires bursts | Break a rotor, use cover |
| Cinder | 390 | Flies low and burns the ground | Shoot the tank under it |
| Wrecker | 520 | Rolls up and rams, sends waves through the ground | Step aside, hit it while it is open |
| Mauler | 1,900 | Stalks, jumps far, tears | Break the legs, hit the core behind |
| Bulwark | 4,200 | Walks slowly, two gun pods and a mortar | Shoot off the pods, keep moving |

**Rivals** come alone or in pairs, hostile, careful or friendly. They take cover, flank, throw grenades (or a rubber duck), drop a banana
peel when they run, heal, call to each other and carry real loot. TALK offers a truce to those who are not shooting yet. There are 48 of them, each with a
name, body, face and clothes of their own, so the same name is always the same person. A band on the left arm tells the
squad's mood: red shoots, green is friendly.

**Every one of them is somebody.** Bruno repairs things while he robs you, Signe is an accountant and not a witch, Kofi has
been jogging for nine years. Each has a voice and 28 lines of their own (`src/config/lines.ts`): for meeting you, fighting,
reloading, being hurt, a grenade, losing sight of you, a mate who falls, a truce, winning, and the last word. Pairs pass the
time while they feel unwatched, so whoever sneaks up hears them before seeing them. Peaceful ones say hello first. Nobody
tells the same joke twice in a raid (`src/ai/chatter.ts`).

**And everybody has something they love to do when nobody is looking.** Joss rides a horse on a stick. Greta holds a funeral for a robot.
Ludo swims on dry land, Vesna listens to a wall, Ulf runs a shop for ice in a valley full of snow. Sneak up and watch: they hear and see
less while they are at it. Come too close, and they freeze, stare, throw up their arms, drop everything, and think of an excuse. Then
they think of the gun. Friendly ones are only embarrassed, and with those who are on your side you may stay until the end.

**Whoever you caught leaves you their clothes.** Haru's bathrobe, Casimir's coat and top hat, a costume that is a bush: 48 outfits, for nothing and for
good, with your own face and beard on top, and with armor and a backpack over them. They protect you from nothing, but down there rivals who mean
harm take you for the one they know. They let you come near, wave, and call you by the wrong name ("My apprentice! Finally! You're only three years
late!"). A moment later they look twice, and it is a fight like any other, except that you are standing right in front of them. That works once with
every group. Wave back, and some of them never notice. It does not work when the owner stands beside them, and now and then the owner
comes down on the next lift to see who has got their clothes.

**The grand hotel still has its staff.** The Concierge wears a tailcoat and the bell from the reception desk, which rings when
he is hit on the head. For him the hotel never closed, and everybody with a gun is a guest who has not paid. His Bellhop carries
somebody's suitcase, is paid in mints and would rather be elsewhere. They are always hostile, and always together.

**The Foreman has one hour to go.** His shift in the machine hall ends at seven, and the clock on its wall stopped at six. He is a
Bulwark under a hard hat that is far too small, he let the others go because they kept breathing on the machines, and he has been
employee of the month ever since. Whoever wears a hat must be the new one. Whoever does not gets a written warning first.

**A circus lives round the station.** It missed the last lift and has been there ever since. Henk eats the sandwich the lifter has
been looking for, and hides it behind his back as soon as the lifter turns round (turn him with a finger). Lupe, the ringmaster,
dances on a road barrier. Arvid carries a crate back and forth, because nobody has told him where to put it. Kit repairs a toaster
that shoots back. The fifth is no circus artist but the lifter's Grandma, who juggles bombs. Tap any of them and they answer; now and
then they say something without being asked. Whoever comes home alive is thrown into the air by all of them, on the beat of the song.
When the song asks who has got the sandwich, the lifter waits for the answer up there, and everybody looks at Henk.

- The jokes are our own, none from other games, films or real people, and none about where somebody is from, how old they
  are, or whether they are a man or a woman. They are about what somebody wants, thinks of themselves, or gets wrong.
- A line has at most twelve words. In a fight it is over before it gets in the way.

**Difficulty** follows the player's level: enemies aim a little better, hit a little harder and there are more of them
(bigger groups from levels 2, 3, 4 and 6). With the free kit a careful player comes home nearly always at level 1, and about every
second time at level 6. Better gear moves that line.

## 5. Gear

| Part | Free | To buy |
| :--- | :--- | :--- |
| Gun | Ridge Carbine | Six cheap ones for 350 to 2,400, see below · Vesper-9 SMG 3,200 · Knocker-12 4,200 · Longhand .308 7,500 |
| Sight | Iron sights | Red dot 1,200 · Long scope 3,600 |
| Muzzle | Flash hider | Muzzle brake 1,400 · Suppressor 3,900 |
| Barrel | Standard | Short 900 · Long 2,800 |
| Magazine | Short | Long 900 · Drum 2,800 |
| Rounds | Ball | Soft 600 · Hard 1,600 · Spark 1,900 |
| Shield | 60 | 90 for 2,600 · 125 for 7,500 |

- The gun in the player's hands is built from these parts. All of them, and all gear, have a real picture in the armory.
- **Helmet, vest and backpack** are chosen one by one. Each piece changes one thing about a raid, and is known by its outline
  from across the road. It is on your lifter in the menus and in the raid; about 40 of 100 rivals wear a special vest, and what
  they wear is what they drop. Bram sells helmets, vests and backpacks.

| Helmet | Price | What it does |
| :--- | ---: | :--- |
| Bare head | free | Nothing |
| Thick Skull | 300 | Blasts a tenth less. The Foreman in the machine hall leaves everybody alone who wears a helmet; hats hang at his doors |
| Cragsman | 1,200 | Falls hurt half as much, blasts a quarter less |
| Slagface | 2,600 | Fire does nothing, blasts hurt a third less |
| Long Ears | 3,400 | Rings show every step within 26 m, through walls: orange machines, red enemies, green friends |
| Deep End | 5,600 | An eighth less of every hit, frost and storm do nothing; 7 % slower sprint |
| Borrowed Face | 6,800 | Machines take you for one of theirs. A shot takes 12 seconds to forget, a called lift 25 |
| Canary | 9,000 | The bird takes the blow that would have killed you, once a raid, and is gone |

| Vest | Price | Takes of every hit | What else it does |
| :--- | ---: | ---: | :--- |
| Sleeping Bag | free | 10 % | |
| No Entry | 2,000 | 18 % | |
| Bathroom Wall | 4,800 | 26 % | |
| Potbelly | 10,500 | 34 % | |
| Good Doctor | 3,600 | 15 % | Medicine takes half the time and gives 40 % more |
| Brass Band | 4,200 | 10 % | Twice the spare rounds, reloads a quarter quicker |
| Hair Raiser | 5,400 | 12 % | The shield is back twice as soon, and lightning jumps at enemies within 4.5 m |
| Backfire | 7,200 | 18 % | The shield goes off when it breaks: 6 m, 120 damage, then 20 seconds to cool down |

| Backpack | Price | Room | What else it does |
| :--- | ---: | ---: | :--- |
| Rucksack | free | 6×4 | |
| Day Trip | 900 | 5×3 | 8 % faster sprint, sprints and rolls cost 40 % less |
| Party Line | 3,800 | 6×4 | Shows closed cases within 30 m through walls, a called lift comes in half the time |
| Kitchen Sink | 4,400 | 7×5 | 6 % slower sprint |
| Rainy Day | 5,200 | 6×4 | The inner pocket is 4×2 instead of 2×2 |
| Kettle | 6,400 | 5×4 | Rolls become leaps on steam, 2.3 m high; falls do nothing |

- Every piece in the armory says what it does, and when it is picked, what the shop thinks of it. Those jokes are ours; the
  humour is dry, a little rude, and never at the cost of knowing what a thing does.

**Odd attachments** are household things that somebody has screwed onto a gun. Each has one trick, and one sees and hears it
happen. Bram sells them, cases and machines hold them now and then, and three rivals in ten carry one, which they drop.

| Attachment | Goes on as | Price | What it does |
| :--- | :--- | ---: | :--- |
| Weathercock | Sight | 3,000 | Turns to whoever is closest within 60 m, walls or not, with an arrow on the ground. Crows when somebody comes near unseen |
| Good Seats | Sight | 4,200 | Whoever you look at through it stands on a stage for 8 seconds, visible through walls as a golden statuette, and takes 10 % more. Applause when they fall |
| Crystal Ball | Sight | 6,800 | Shots bend up to 8 degrees towards whoever you mean |
| Loudmouth | Muzzle | 3,600 | Every shot shoves whoever stands within 8 m, and blows grenades back. Heard from 120 m |
| Bad Breath | Muzzle | 5,200 | Every shot breathes fire 6 m far. Shields do not help against it |
| Tea Cosy | Muzzle | 4,600 | Heard from 14 m instead of 24 with a suppressor; 8 % less damage |
| Trombone | Barrel | 5,800 | Every hit in a row is one note higher and 6 % harder, up to 72 %. A miss starts over |
| Corkscrew | Barrel | 6,400 | Goes through everybody in line and through walls up to half a metre |
| Candelabra | Barrel | 4,900 | Three shots side by side, each with 45 % of the damage |
| Piggy Bank | Magazine | 3,000 | Pays 40 to 300 for every kill |
| Lunchbox | Magazine | 3,800 | A full reload heals 12 |
| Goldfish Bowl | Magazine | 4,400 | One shot in four costs no round |
| Jack-in-the-box | Magazine | 5,400 | Plays "Pop! Goes the Weasel" one note a shot. The last round bursts: 4.5 m, 115 damage |

**Plain guns** are what lies about down there: every fourth piece of gear that is found in a box is one of these six, more than half of the rivals without a gun of their own carry one, and the workbench
makes each of them from its first level on, out of one to three finds. They take every part. Each is good at one thing and pays for it with another, so that a dear gun is another way to play and not the only one.

| Gun | Shop | Workbench | Good at | Bad at |
| :--- | ---: | ---: | :--- | :--- |
| Clerk 9 | 350 | 100 and a cable clamp | Up in no time, reloads in a second, and one runs 9 % faster with it | Reach, small magazine |
| Biscuit Tin | 700 | 150 and two seed tins | Heavy bullets up close, hardly kicks | Slow fire, wide spread |
| Gatecrasher | 1,200 | 350, a cable clamp and two popcorns | Nine small shells one right after the other | Nothing beyond a room |
| Farmhand .30 | 1,300 | 350, a copper coil and a cable clamp | 168 damage, across the valley | Slow fire, eight in the magazine |
| Postman | 1,700 | 400, a gun part and a cable clamp | Straight and calm at a distance | Small bullets |
| Porter | 2,400 | 700, a gun part and two lunch boxes | Ninety rounds in one go | Slow to raise, slow to walk with while firing, 4.6 seconds to load |

**Rounds.** Four kinds only trade one strength for another: ball (free), soft 600, hard 1,600, spark 1,900. Four more do something of their own, in every gun that takes rounds:

| Rounds | Shop | Workbench | What they do |
| :--- | ---: | ---: | :--- |
| Rubber | 900 | 240, a shoe and a bar of soap | Bounce off up to four walls, turn a little towards whoever is there, and hit 30 % harder after each |
| Honey | 1,300 | 350, two seed tins and a lunch box | Each hit makes slower, down to 38 %. Whoever is covered is stuck for 1.5 seconds; then bees come for 5 seconds and fly on to the next one |
| Popcorn | 1,500 | 450 and three popcorns | Six tenths of the damage wait inside and pop together 0.75 seconds after the last hit, 2.8 m wide |
| Hot | 2,100 | 600 and two lamp oils (bench 2) | Burn for 3 seconds, past any shield, and set fire to whoever stands within 2.3 m |

**Unusual guns** change what a fight is about instead of being a better carbine. Each one takes only some parts; the others
stay at home and are not lost with it. Rivals carry them too, three kinds in each raid, and drop them. Bram sells them, the
workbench makes them cheaper out of what is found in the valley. The last four in the table are put together from things out of the
household, like the odd attachments.

| Gun | Price | What is special | Parts |
| :--- | ---: | :--- | :--- |
| Twice Shy | 1,900 | Both barrels at once: throws people and light machines, and its owner a step back. Fired at the floor it is a jump. A roll or a kill loads it | Barrel, rounds |
| Bellringer | 4,800 | Hits on heads and weak spots ring and make the next one harder. The third in a row shakes everybody around off their feet | Sight, muzzle, rounds |
| Sawtooth | 6,200 | Blades go through everybody, bounce off walls up to five times and turn to the next enemy after each bounce | Sight, magazine |
| Cloudburst | 6,900 | Lobs canisters, over walls when it must. Aiming shows where they land. Rounds decide how they burst: soft wide, hard narrow, spark stops machines | Sight, rounds |
| Live Wire | 8,200 | Lightning up to 20 m that finds its way and jumps to three more. Eats shields, makes people twitch | Magazine |
| Millrace | 8,900 | 120 rounds from turning barrels: they need a moment to start, and you walk slowly while they turn | Rounds |
| Hush | 3,400 | A coat hanger that shoots cocktail umbrellas, without a sound. Whoever suspects nothing takes two and a half times as much, and whoever dies of one leaves by air. Umbrellas can be picked up and used again | Sight (odd ones too) |
| Riveter | 5,400 | A stapler with an alarm clock. The rivets stay where they hit. When the shooting stops the clock rings, and all of them go off in a row, each one in the same body harder than the last | Magazine |
| Stoker | 6,600 | A barbecue. Flames up to 12 m over everybody at once, and fire that stays on the ground. People who catch fire run round in circles instead of shooting. A marshmallow roasts on it: let go while it is golden and it heals 15, let it burn and the flames are hotter | Magazine |
| Breakwater | 12,500 | A lighthouse. Hold until the lamp is bright, then one beam goes through walls and everybody behind them. Whoever looks into the lamp shoots wide | Sight (odd ones too) |

- **Against rivals with one of these:** a bright line means that a Breakwater is about to fire, step out of it. A roll shakes off
  rivets. A barbecue reaches 11 m and not one more. An umbrella flies slowly enough to step aside.

**One of a kind.** Each of the 48 lifters, The Concierge and Bellhop have a gun that is theirs alone, painted in the colours they wear
and with what they are known for. Tamsin's Twice Shy says HOLD MY SOUP, and what drips from it is not soup. Wanda, who never forgets
the rent, has painted hers RENT IS DUE. Osk's Vesper is a sign for a wet floor, Casimir's Longhand is written full with his speech and
goes on on the other side, and Suri's says NOBODY HERE. The parts on it change from raid to raid, the paint never does. Who has which one:
`src/config/ownguns.ts`.

- **Nobody sells them.** One takes such a gun off its owner and gets home with it. It hits 15 % harder than the same gun out of the shop and is
  better at being looked at. As long as it is with the player, its owner comes down with a plain one.
- **There is only one.** Whoever dies with it, or on the way home with it, has given it back: "Vik has FAMILY TIES back. There was cake."
  Insurance covers it like any other gun.
- In the armory the slot GUN has a second side, ONE OF A KIND n/50: yours, those one has seen in the wrong hands, and shadows of the
  others. Each has something to say about itself.
- The card of a rival whom you meet for the first time says CARRIES FAMILY TIES, a golden light stands over the pack of whoever had one,
  and in the pack it lies on a golden card.
- **Each has a trick,** and writes what it does into the air like a comic: TIMBER!, 7/10, PAID IN FULL! Most make the gun about a quarter
  stronger, some only funnier or more useful. Nothing that a trick does to somebody hurts the player, and it works only in the player's hands.

| Gun | Whose, and what it is | Its trick |
| :--- | :--- | :--- |
| Unpaid Tab | Mara, Ridge Carbine | Every hit leaves a chalk mark over their head. Each mark makes the next hit 12 % harder, up to five |
| Count to Three | Ilse, Longhand | ONE, TWO, THREE! The third hit counts 2.2 times and throws them back |
| Call-Out Fee | Bruno, Riveter | 30 scrap for the first hit on anybody, 50 for finishing the work |
| Leg Day | Tove, Millrace | Three hits on the legs and down they go. Other hits count a third |
| Déjà Vu | Anselm, Longhand | Every hit comes back 2.4 seconds later with 40 % of its strength |
| Plus One | Joss, Knocker-12 | Every hit pulls them closer |
| Going Viral | Nico, Vesper-9 | Hearts and followers: 5 % harder for every kill, up to ten |
| Slow Cooker | Hedda, Stoker | Whoever the flame touches cooks on for 5.5 seconds: rare, medium, well done. Then the bell rings and that hurts |
| Do Not Disturb | Lenz, Hush | 40 % harder on whoever suspects nothing, and everybody within 18 m of them forgets about you |
| Rough Landing | Sanna, Ridge Carbine | Every fifth hit sends them more than two metres into the air. Coming down hurts |
| Timber! | Corin, Sawtooth | Whoever falls knocks everybody within 4.8 m over |
| Inner Peace | Amaya, Longhand | Stand still for two seconds: half as much damage again, and the shield comes back |
| Participation Trophy | Oona, Ridge Carbine | A miss goes back into the magazine |
| Rent Is Due | Wanda, Twice Shy | 20 scrap for every hit, 45 from whoever stands still |
| Final Notice | Signe, Riveter | 60 % of what it takes off a shield goes onto yours |
| Hold My Soup | Tamsin, Twice Shy | Up to 75 % harder, the less life you have left |
| Long Story | Otto, Millrace | Up to 60 % harder while it keeps talking. A second of silence, and it has to begin again |
| Personal Best | Kofi, Vesper-9 | Loads itself while you sprint. A kill gets your breath back |
| Dripping Tap | Haru, Ridge Carbine | A round drips into the magazine every 0.85 seconds |
| From One to Ten | Emil, Knocker-12 | Every shot gets a grade: a one hits with 70 %, a nine with 160 %, a ten with 260 % |
| Cliffhanger | Idris, Longhand | The last round in the magazine hits like four |
| Zero Stars | Tadeo, Knocker-12 | Every kill heals 22, and gets a bad review |
| Bug Spray | Sven, Stoker | 80 % harder on Skitters, Maulers and Bulwarks |
| Buy One, Get One | Baptiste, Vesper-9 | Every second round is free |
| Lag | Jin, Vesper-9 | Hits arrive 1.3 seconds late, all at once and a third harder. Until then they stutter about |
| Monologue | Casimir, Longhand | Up to 2.4 times as hard after three seconds without a shot |
| Late Checkout | The Concierge, Bellringer | Whoever has less than 40 % of their health left (giants: 15 %) is CHECKED OUT |
| Excess Baggage | Bellhop, Vesper-9 | Up to 50 % harder with a full backpack |
| Last Stop | Petra, Ridge Carbine | Every fifteenth hit calls the ghost of a bus. It is there a second later, says LAST STOP and does not stop |
| Contempt of Court | Ngozi, Knocker-12 | Every third hit a judge's hammer, larger than they are, comes down on them and whoever stands beside them. ORDER! |
| Express Delivery | Mei, Knocker-12 | Every third hit gets a parcel delivered, from nine metres above |
| Wet Floor | Osk, Vesper-9 | Kills and every tenth hit leave a puddle and a yellow sign for 14 seconds. Everybody slips in it but you |
| Nobody Here | Suri, Longhand | After a kill you are a cardboard bush for five seconds. Nobody sees you, and the first shot out of it hits half again as hard |
| The Whole Squad | Imani, Ridge Carbine | Three garden gnomes march ahead of you like geese and shoot at whatever you hit. A kill brings another one, up to seven |
| Five More Minutes | Mato, Hush | Whoever is hit and lives falls asleep for four seconds, and so does everybody within 4.5 m. Numbered sheep jump over them. Who is woken by the next bolt feels it 60 % harder |
| Big Head | Femi, Breakwater | Whoever sees the light gets a head more than twice as large for nine seconds, walks slower under it and takes a third more. In the end all the air comes out |
| Wrong Turn | Noor, Breakwater | Whoever sees the light and lives forgets you and walks off somewhere else for four seconds. The gun gives directions |
| Makeover | Dalia, Vesper-9 | Every hit makes them pinker, and the pinker they are, the more it hurts, up to a third more. FABULOUS! |
| Heat Wave | Runa, Ridge Carbine | Every hit makes them slower and bluer. The fourth one makes a snowman, of a giant the ninth |
| Holiday Snaps | Ludo, Knocker-12 | The first hit takes their picture, and it hangs beside them. The flash blinds them for 1.3 seconds, and everything hurts a fifth more meanwhile |
| Family Ties | Vik, Ridge Carbine | Red wool ties the last two you have hit together. One feels 55 % of what hurts the other, and when one falls, the other comes flying |
| Word of Mouth | Carla, Bellringer | Whoever it hits tells on everybody within 36 m. A sign stands over each of them for 6.5 seconds, through walls too, and they take a fifth more |
| Small Business | Ulf, Longhand | Every hit makes them smaller, down to 40 %, and weaker, slower and squeakier. After twelve seconds they are all grown up again |
| Power Chord | Rike, Live Wire | Every sixth hit is a chord that pushes them back. It knows three. The third one throws everybody within 4 m |
| Bass Drop | Zuri, Ridge Carbine | Every kill drops the bass, and everybody within 7 m has to dance for 2.8 seconds |
| Surprise Party | Dario, Cloudburst | Whoever falls is a party: paper, a horn, and everybody within 4.3 m flies away |
| Exhibit A | Vesna, Longhand | Whoever falls was two ducks all along. They run after the others and burst |
| Second Chance | Greta, Live Wire | Machines you break get up again and work for you for 16 seconds, up to three of them. HI! I AM STEVE. Then they quit |
| House Rules | Yun, Vesper-9 | Deals a card with every reload: spades hit a third harder for a magazine, hearts heal 28, diamonds pay 60, clubs make the next one you finish explode. The joker does all of it |
| Mmmf | Goran, Sawtooth | Something else after every reload, borrowed from 13 of the others. He says which, through his scarf |

**A second gun.** Any gun in a pack or a case can be used at once (USE IT). One's own then hangs on the back, over the backpack, and a button, X, the mouse
wheel or LB changes them in half a second. The new one takes the parts one has brought, as far as they fit, and comes with a full magazine
and half of its spare rounds. It changes guns by itself when one has nothing left to shoot. The gun from home never leaves: whoever takes a third gun puts the second
one back where that was. Getting home with it makes it yours.

**Something to hit with** is always at hand, one kind at a time. HIT swings it: a slap, a backhand and a blow from above, which hits 1.8 times as hard, as long
as one keeps tapping. The lifter leaps at whoever stands within 4.4 m, so nobody has to walk the last steps. Whoever has not noticed anything takes
2.6 times as much. Everybody beaten gives back 14 % of the spare rounds, and with nothing left to shoot FIRE hits too. Giants only stagger at the third blow.
Furniture breaks. It never runs out, and no rival is safe from being killed with a fish.

| Thing | Price | Damage | What it does |
| :--- | ---: | ---: | :--- |
| Family Pan | free | 62 | They see stars. Four generations of eggs |
| Daily Bread | 900 | 46 | Longest and quickest. Every kill is a bite to eat |
| Slap of the Day | 1,700 | 56 | Whoever is slapped slips as if on a banana peel |
| Pump Action | 2,900 | 60 | Every hit pumps a few spare rounds out of them |
| Herd Mentality | 3,700 | 64 | Every hit rings, and all who stand close hold their ears |
| Lawn Order | 5,300 | 88 | Slow, and whoever meets the gnome leaves the ground |

**Up to four guns** go through a raid: the main one, a second one of one's own, a small one at the hip, and one that somebody else has lost. The button beside the
rounds changes to the next one that has something in it, FIRE does so too when the gun in hand is empty, and the bag page has all of them to choose from. Parts belong to
each gun; a box of rounds feeds them all. What hangs on the back and at the hip can be lost and insured like the rest.

| At the hip | Price | Rounds | What it does |
| :--- | ---: | ---: | :--- |
| Pea Shooter | free | 16, for ever | Weak and quiet. Nobody is ever without a gun |
| Clerk 9 | 350 | 20 | The plain little one, which can also be a main gun |
| Party Popper | 900 | 1 + 16 | One pop at arm's length, and everybody flies. Confetti included |
| Last Word | 1,600 | 6 + 30 | Heavy. The sixth round hits three times as hard |
| Cry for Help | 2,300 | 1 + 9 | A flare. Where it lands, the ground burns |

**Ammo crates** stand in 18 of 42 places, others each raid, one of them within 45 m of every lift. A crate fills the spare rounds of every gun and is full
again after two and a half minutes; until then a duck lives in it. The map shows them all. Whoever has less than a fifth of their rounds left sees a green sign to the nearest.

**Things to throw** hang on the belt, one kind at a time, as chosen in the armory. They are there again in every raid, and lost with the kit.
Hold THROW and slide to aim, let go to throw; a tap throws at once. They hurt little. They make somebody harmless for a while.

| Thing | Price | In a raid | What it does |
| :--- | ---: | ---: | :--- |
| Top Banana | free | 3 | Whoever steps on the peel goes flying, friend, foe and lifter. People lie on their backs and see stars for 2.4 seconds, machines whirl about. Crouching gets past it |
| Duck and Cover | 1,800, or 900 and a machine part | 3 | Hops, quacks and bursts into foam. Five ducklings run after whoever is nearest, each with a small burst of its own. With nobody to run after they walk behind the lifter in a row |
| Snow Day | 3,200 | 2 | A glass dome 11 m wide with six seconds of winter in it. Whoever stands inside becomes a snowman for 5 seconds. The first hit breaks him and takes up to 45 % of his health. Giants only shiver |
| Last Dance | 4,600, or 2,500 and an optic prism | 2 | The ball rises, the music starts, and everybody who sees it within 11 m dances for 5.5 seconds, giants for half as long. The lifter joins in when he has nothing better to do |

- About four rivals in ten carry a duck or a peel. A bullet makes their duck go off early, and ducklings can be outrun.
- Gear found in the valley is yours once it is home.
- **Insurance** costs 30 % of the kit and brings it back once. **Same kit again** buys the last one in one tap.
- The **inner pocket** (2×2, with a Rainy Day 4×2) always comes home.
- A good raid brings 8,000 to 12,000 tokens, a good kit costs about 10,000.

## 6. The raid screen

The middle stays free, and what matters most is where the eyes are already.

- **Top:** the compass with both lifts and the supply pods, how far they are, and a small arrow when one is a storey higher
  or lower. Under it the time that is left. When a lift is on its way, its card counts the seconds and changes from orange
  (coming) to green (here) to cream (doors closing). Below that, who you are shooting at.
- **Bottom, between the thumbs:** the shield in cells of about 24 points that burst one by one, and health in cream, with
  what the last hit took in red. A thin yellow line shows your breath while it is not full. BLEEDING, LEG and COLD stand
  above it. Held upright, all of this is at the top left.
- **Left:** the name of the place you walk into, and a card for everything you pick up, with its worth.
- **Top left:** a card with the living face of a rival the first time you see them in a raid, their name and what one should know about
  them. New faces are counted, up to 48; after that it only says YOU AGAIN. Orange shoots, green is friendly.
- **Over their heads:** what they say, for as long as they speak.
- **Round the aim:** hits, where a shot came from (red), who is noticing you (yellow, red when they have), grenades, RELOAD
  before the magazine is empty, OUT OF ROUNDS: FIRE HITS once nothing is left, and what an unusual gun has built up. What earned you experience is told below it.
- **In the valley:** a dot on every case that nobody has opened, and a sign on the thing within reach.

Six buttons are always there: FIRE, AIM, HIT with a picture of what one hits with, ROLL, CROUCH, RELOAD with your gun above its ammunition. HEAL, OPEN / CALL / GET IN
and TALK come when they make sense. THROW is there for somebody who carries something to throw: it shows the thing itself and how many are
left, holding it and sliding aims, letting go throws, and the bag or the pause menu puts the thing away again. Whoever has a second gun
sees it on a small button beside RELOAD, and a tap takes it off the back. ROLL turns cream and shows an arrow over a block while something stands in front that it would
take you over; with a keyboard SPACE CLIMB appears. Map, bag and pause sit in the top corner. Every button can be moved, resized and made paler, separately for the inner screen,
the cover screen held sideways and held upright.

**The first raid** is led by one line, and by nothing else. A plate in the menu says in three steps what a raid is about. Down in the
valley a single sentence stands where one looks anyway, and changes with what has been done: open a case, call a lift, get in. A yellow
sign hangs on the nearest case until one has been opened. Nothing stops, nothing has to be tapped away, and whoever does something
else first is left alone. Whoever has come home once never sees any of it again.

**Cases and the bag** lie side by side, so that you see what still fits. The case is under the thumb that opened it: a second
tap on the same spot is TAKE ALL. What is in it comes to light one after the other, and next to each thing is how much room
it takes. The bag alone shows what you have on you instead: both guns, health, shield, and medicine to use with one tap. The valley
goes on meanwhile, and you can walk; a tap beside the sheet closes it. Only the pause menu stops the time.

**Things have faces.** Everything one can find, and all medicine, is a picture of the thing itself, taken in one light, in the bag, in cases, on
the cards, in the stash and in town. Gear shows the piece itself. The colour of the tile says how rare it is, and a long thing lies long. Look
closely: labels, maps and tags have something to say too.

**The map** hangs from the top like the bag, and the valley goes on below it. It opens on the whole valley, or on the floor of the hotel
that you stand on, and it shows what somebody could know who walks there: the way so far, the lifts and how long they take, the supply pod,
every case you have seen (yellow while it is shut), and in frost the fires. No enemies, and no cases that nobody has seen yet. A tap sets a
mark of your own, which then stands on the compass and in the valley until you get there. Every floor has a button, with a yellow dot when
something is left up there; the map goes with you from floor to floor unless you are looking at another one. The buttons belong to the house
nearest to you, or, once you look at a part of the valley, to the one in the middle of the map. Its name is orange.

**On a computer** there are no buttons on the glass. The gun, what is left in it, medicine and bag stand at the bottom right with
their keys, health at the bottom left, and the key for a thing is written on the thing: E OPEN. Somebody who has never been down
sees all keys on the ride. The screen follows what was used last: touch it and the buttons are back, press a key or push the
mouse and the keys are, and a gamepad brings its own signs. On big windows everything grows, so that it can be read from a chair.

The menus have keys as well: Q and E turn the pages, Enter goes down, Esc goes back one step. The pages hang at the top in the
middle, where a wide window has room, and things in the stash carry their names, because a mouse pointer covers less than a thumb.

A mouse aims better than a thumb, so it gets less help: nothing slows it down, pulls it or shoots by itself, and only 30
percent of the bend that carries a near miss onto an enemy. The slider AIM HELP changes that share. The raid waits when the
mouse is gone, after Esc or in another window.

## 7. Sound

A rowdy party band plays along with the raid. Changes come on the beat.

| When | What plays |
| :--- | :--- |
| In town | The song, then the band's quieter pieces |
| The ride down | The beat |
| Nobody has seen you | Muted trombone, tuba, finger snaps, and pauses |
| Somebody looks for you | The beat drops in |
| A fight | The whole band |
| A storm, or a giant who has it in for you | The circus |
| A giant is beaten | The circus goes mad and stops dead |
| A disco ball goes up | Somebody scratches the record, and disco comes out of the ball until it falls |
| The last ten seconds before a lift opens | Drum roll, and everything breaks loose with the doors |
| On the way home | The song from "Last lift out!" on, and it goes on in town |
| You go down | Somebody stops the record |

- **Your lifter cracks jokes**, 154 of them, about whatever happens: robots that notice him and robots that come apart, an empty
  magazine, a broken shield, rare loot and plain junk, houses he has never been in, the weather, his own gear, prices
  at home. When nobody is about he talks to himself. He is brave, greedy and easily pleased, misses his sandwich, calls every robot a
  toaster and wants Grandma to be proud. He never swears, and never makes fun of the player. Dry and close, no echo.
- He tells all his jokes before he starts again, and a long one never twice in the same raid. The words are on the screen too.
  "Wisecracks" in the settings turns him off.
- **Rivals speak** from where they stand. They are understood up to about 40 metres, never more than two at once unless it
  cannot wait. The band steps back for them, and your lifter lets them finish.
- The guns, blasts and voices of the machines are recordings, made for this game. Steps, doors, hands on a gun, wind, rain and fire
  are real too. One hears what somebody walks on: gravel and grass, stone, steel stairs, floorboards, and snow in a cold snap.
- Everything in the valley has direction, distance and echo, and walls make it duller. A shot rolls between the mountains, cracks
  in a bedroom and thunders in the lobby of the hotel. How it is made: [SOUND.md](SOUND.md).

## 8. Picture

- Light and shadow of the valley are computed once by the art tools and stored; the sun's shadows near the player are
  live. See [ART.md](ART.md).
- **Effects are loud, bright and a little silly.** Machines burst into gears and springs, giants roar so that the air bends and
  go out in a chain of blasts with fireworks behind them, rare loot stands in a pillar of light, a storm has real lightning,
  and the third hit in a row with the Bellringer swings a bell of light as big as a church's (`src/fx`).
- **The hotel is no quiet place for a fight.** Feathers fly out of beds, books and letters out of shelves and desks, boxer shorts out of
  wardrobes, fruit out of the fridge. Bathtubs and toilets become fountains, chandeliers rain crystals, the bell on the desk rings, and
  whoever hits the radio hears our own song.
- **And in the end it breaks.** Each piece falls apart into its own legs, boards, cushions and bottles, and stays like that until the next raid. A
  chandelier comes down on whoever stands below it (up to 170 damage), a locked door falls out of its frame and shows what the management
  has put behind it, red barrels do what red barrels do in every game, and a fire extinguisher flies round the room. The first of each kind gets
  a remark ("Royal flush", "Now in B flat"), and the hotel writes a bill that nobody will ever pay (chapter 3, the post).
- **The valley answers, too.** Three cars, two lorries and the bus of line 42 can be shot, and are not happy about it. They sound their alarm, which lures up to
  four enemies who are near enough to hear it, and say what they think ("Please step away from the vehicle."). When they have had enough they burn, blow up
  (up to 210 damage, 9 m), fly five metres high, come down on whoever stands there, and have a last word when it is quiet again ("Door ajar."). Lamp posts
  fall away from whoever shot them, solar panels let a whole sunny afternoon out at once, and crates and barrels do what they do indoors. All of it stands
  there again in the next raid.
- **A storm carries the circus away.** Umbrellas, balloons, a beach ball and somebody's washing cross the picture with the gusts, a clown
  rides by who is nothing but a hat, a nose, gloves and shoes, the lifter's lost sandwich floats past his nose, and once the whole
  tent flies over the valley in a flash of lightning. Nothing of it hurts, and all of it can be shot.
- **They never hide the player for long.** A blast right in front of the lens bursts open to the sides instead of filling the
  screen, and what glows on the ground stays on the ground, below everybody's knees.
- Goals for the Fold 7: 60 pictures a second, up to 200 draw calls, up to about 900,000 triangles in the biggest fight.
- **Indoors** it is dark, and the eyes get used to it: the picture gets brighter after a moment, as in life. They do the same in a narrow street
  where the walls keep the sun out. A lamp on the lifter's strap helps. The settings have a slider for the brightness, for playing in daylight.
- **Auto** lowers the number of dots first, then grass and shadow, and tries again after a while of smooth running
  (`Stage.pace`). 120 pictures a second can be switched on.

## 9. Changing how it feels

Say "too floaty" or "they hit too hard", or open TUNE, move the sliders and send what COPY gives. Whoever gets that list
changes the first number of each named dial in `src/config/tuning.ts` and nothing else.
