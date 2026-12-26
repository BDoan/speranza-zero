import { gear, MED_FULL, MED_PRICE } from '../systems/armory';
import type { Needs } from '../systems/needs';
import { MedPouch, template } from '../types/game';

/** Which page of the workbench a recipe stands on. `sick`: Dr. Seva makes it, in the sick bay. */
export type Shelf = 'guns' | 'parts' | 'wear' | 'rounds' | 'sick';

/** Something that can be made at home out of what the valley leaves lying around. */
export interface Recipe {
  /** A piece of gear by its key, `med:` and a medicine, `thing:` and something of the valley, or `bag`: all the medicine there is room for. */
  id: string;
  shelf: Shelf;
  /** How far the workbench or the sick bay has to be built. */
  level: number;
  tokens: number;
  needs: Needs;
  /** So many of it at once. */
  n: number;
  name: string;
  line: string;
  quip: string;
}

const made = (shelf: Shelf, id: string, level: number, tokens: number, needs: Needs, quip = gear(id)!.quip): Recipe => ({ id, shelf, level, tokens, needs, n: 1, name: gear(id)!.name, line: gear(id)!.line, quip });
const cure = (id: keyof MedPouch, n: number, level: number, tokens: number, needs: Needs, name: string, line: string, quip: string): Recipe => ({ id: `med:${id}`, shelf: 'sick', level, tokens, needs, n, name, line, quip });

/** Tokens and things together cost clearly less than the same piece in the shop. */
export const RECIPES: Recipe[] = [
  made('guns', 'gun:clerk9', 1, 100, [['cable_clamp', 1]]),
  made('guns', 'gun:partypopper', 1, 250, [['popcorn', 1], ['guest_soap', 1]]),
  made('guns', 'gun:lastword', 1, 450, [['cable_clamp', 1], ['copper_coil', 1]]),
  made('guns', 'gun:cryforhelp', 1, 700, [['lamp_oil', 2]]),
  made('guns', 'gun:biscuit45', 1, 150, [['seed_tin', 2]]),
  made('guns', 'gun:gatecrash12', 1, 350, [['cable_clamp', 1], ['popcorn', 2]]),
  made('guns', 'gun:farmhand30', 1, 350, [['copper_coil', 1], ['cable_clamp', 1]]),
  made('guns', 'gun:postman5', 1, 400, [['weapon_part', 1], ['cable_clamp', 1]]),
  made('guns', 'gun:porter60', 1, 700, [['weapon_part', 1], ['lunch_box', 2]]),
  made('guns', 'gun:twiceshy', 1, 450, [['cable_clamp', 2]]),
  made('guns', 'gun:vesper9', 1, 1100, [['weapon_part', 2], ['copper_coil', 1]]),
  made('guns', 'gun:kestrel12', 1, 1500, [['weapon_part', 2], ['lamp_oil', 1]]),
  made('guns', 'gun:hush', 1, 1300, [['bathrobe', 1], ['weapon_part', 1]]),
  made('guns', 'gun:bellringer', 1, 1700, [['hotel_bell', 1], ['weapon_part', 2]]),
  made('guns', 'gun:ferro308', 2, 2600, [['optic_prism', 1], ['weapon_part', 2]]),
  made('guns', 'gun:riveter', 2, 2300, [['safety_memo', 2], ['foreman_whistle', 1], ['weapon_part', 1]]),
  made('guns', 'gun:sawtooth', 2, 2700, [['servo_pair', 1], ['copper_bar', 1]]),
  made('guns', 'gun:stoker', 2, 2100, [['firefly_fuel_cell', 1], ['fondue_fork', 1]]),
  made('guns', 'gun:cloudburst', 2, 2500, [['firefly_fuel_cell', 1], ['lamp_oil', 2]]),
  made('guns', 'gun:livewire', 2, 3000, [['ion_battery', 2], ['copper_coil', 2]]),
  made('guns', 'gun:millrace', 3, 2200, [['leaper_gyro_core', 1], ['copper_coil', 2]]),
  made('guns', 'gun:breakwater', 3, 2400, [['last_bulb', 1], ['optic_prism', 1]]),

  made('parts', 'mag:mag30', 1, 250, [['cable_clamp', 1]]),
  made('parts', 'barrel:compact', 1, 250, [['cable_clamp', 1]]),
  made('parts', 'optic:holo', 1, 250, [['radio_valve', 2]]),
  made('parts', 'muzzle:comp', 1, 350, [['cable_clamp', 2]]),
  made('parts', 'mag:drum45', 1, 700, [['copper_coil', 2], ['lunch_box', 1]]),
  made('parts', 'muzzle:suppressor', 1, 1300, [['suppressor_baffle', 1]]),
  made('parts', 'muzzle:cosy', 1, 1500, [['bathrobe', 1], ['suppressor_baffle', 1]]),
  made('parts', 'mag:lunch', 1, 1400, [['lunch_box', 2], ['weapon_part', 1]]),
  made('parts', 'barrel:candles', 1, 1500, [['silver_set', 1], ['lamp_oil', 1]]),
  made('parts', 'mag:pig', 2, 900, [['silver_set', 1]]),
  made('parts', 'barrel:precision', 2, 900, [['copper_bar', 1]]),
  made('parts', 'optic:scope4x', 2, 700, [['optic_prism', 1]]),
  made('parts', 'optic:weathercock', 2, 900, [['radio_valve', 2], ['copper_coil', 2]]),
  made('parts', 'optic:seats', 2, 900, [['film_reel', 1]]),
  made('parts', 'muzzle:loud', 2, 1100, [['radio_valve', 2], ['foreman_whistle', 1]]),
  made('parts', 'mag:bowl', 2, 1400, [['champagne', 1], ['guest_soap', 1]]),
  made('parts', 'mag:jack', 2, 1200, [['tin_robot', 1], ['weapon_part', 1]]),
  made('parts', 'barrel:corkscrew', 2, 2200, [['champagne', 2]]),
  made('parts', 'barrel:trombone', 2, 1800, [['copper_bar', 1], ['cow_bell', 1]]),
  made('parts', 'muzzle:breath', 3, 1500, [['firefly_fuel_cell', 1]]),
  made('parts', 'optic:orb', 3, 1600, [['optic_prism', 1], ['warden_eye', 1]]),

  made('wear', 'helmet:crag', 1, 300, [['cable_clamp', 2]]),
  made('wear', 'armor:3', 1, 600, [['polymer_plates', 1]]),
  made('wear', 'shield:2', 1, 700, [['arc_alloy_cell', 1], ['copper_coil', 1]]),
  made('wear', 'armor:4', 1, 1800, [['polymer_plates', 1], ['guest_soap', 3]]),
  made('wear', 'armor:doctor', 1, 1100, [['antibiotics', 1], ['field_dressing', 2]]),
  made('wear', 'pack:party', 1, 1300, [['radio_valve', 3], ['copper_coil', 1]]),
  made('wear', 'helmet:slag', 2, 700, [['copper_coil', 3]]),
  made('wear', 'helmet:ears', 2, 1200, [['radio_valve', 3]]),
  made('wear', 'pack:sink', 2, 1500, [['copper_bar', 1], ['cable_clamp', 2]]),
  made('wear', 'pack:rainy', 2, 1900, [['perfume', 1], ['bathrobe', 1]]),
  made('wear', 'pack:kettle', 2, 2400, [['copper_bar', 1], ['lamp_oil', 2]]),
  made('wear', 'armor:band', 2, 900, [['cow_bell', 1]]),
  made('wear', 'armor:coils', 2, 1700, [['copper_coil', 3], ['ion_battery', 1]]),
  made('wear', 'helmet:deep', 2, 1500, [['copper_bar', 1], ['optic_prism', 1]]),
  made('wear', 'shield:3', 2, 2500, [['ion_battery', 2], ['arc_alloy_cell', 1]]),
  made('wear', 'helmet:borrowed', 3, 1800, [['warden_eye', 1], ['servo_pair', 1]]),
  made('wear', 'armor:blast', 3, 2200, [['firefly_fuel_cell', 1], ['polymer_plates', 1]]),
  made('wear', 'helmet:canary', 3, 3300, [['cuckoo_clock', 1], ['seed_tin', 2]], 'The cuckoo has moved out. Gerald has moved in.'),
  made('wear', 'armor:5', 3, 4200, [['copper_bar', 2], ['lamp_oil', 2]]),

  made('rounds', 'ammo:hp_flesh', 1, 120, [['odd_shoe', 1]], 'Soft inside. Like whoever wore the shoe.'),
  made('rounds', 'ammo:ap_m', 1, 450, [['copper_coil', 2]]),
  made('rounds', 'ammo:emp_ion', 1, 350, [['arc_core', 1]]),
  made('rounds', 'ammo:rubber', 1, 240, [['odd_shoe', 1], ['guest_soap', 1]], 'Somebody will miss these soles.'),
  made('rounds', 'ammo:popcorn', 1, 450, [['popcorn', 3]], 'Bram has turned the microwave into a weapon. It was one before.'),
  made('rounds', 'ammo:honey', 1, 350, [['seed_tin', 2], ['lunch_box', 1]], 'There was honey on the sandwich. There still is.'),
  made('rounds', 'ammo:hot', 2, 600, [['lamp_oil', 2]], 'Not near the kitchen, please.'),
  made('rounds', 'gadget:duck', 1, 350, [['arc_core', 1], ['guest_soap', 1]]),
  made('rounds', 'gadget:globe', 1, 1100, [['perfume', 1], ['guest_soap', 1]]),
  made('rounds', 'gadget:disco', 2, 1000, [['optic_prism', 1]]),
  made('rounds', 'melee:bread', 1, 200, [['lunch_box', 1]], 'The sandwich was fresh. That had to be fixed first.'),
  made('rounds', 'melee:trout', 1, 500, [['lunch_box', 1], ['guest_soap', 1]], 'It has been washed. It did not help.'),
  made('rounds', 'melee:plunger', 1, 900, [['cable_clamp', 1], ['odd_shoe', 2]], 'Two soles, one stick, no shame.'),
  made('rounds', 'melee:bell', 1, 1200, [['hotel_bell', 1], ['copper_coil', 1]], 'The hotel has a bell. The cow has one. You have both now.'),
  made('rounds', 'melee:gnome', 2, 1900, [['copper_bar', 1], ['seed_tin', 1]], 'There is a copper bar inside him. He calls it a backbone.'),

  cure('bandage', 3, 1, 0, [['field_dressing', 1]], '3 BANDAGES', 'Stop light bleeding.', 'Clean ones, for once.'),
  cure('splint', 2, 1, 20, [['cable_clamp', 1]], '2 SPLINTS', 'Mend a broken leg.', 'It was good enough for a cable car.'),
  cure('shieldCell', 3, 1, 150, [['arc_core', 1]], '3 SHIELD CELLS', 'Charge your shield.', 'Do not lick them. The doctor did, for science.'),
  cure('medkit', 2, 1, 250, [['antibiotics', 1]], '2 MEDKITS', 'Each heals half of you.', 'Which half is up to you.'),
  { id: 'bag', shelf: 'sick', level: 1, tokens: 300, needs: [['medical', 1]], n: 1, name: "DOCTOR'S BAG", line: 'Fills all your medicine up.', quip: `Worth ${Object.entries(MED_FULL).reduce((a, [k, n]) => a + n * MED_PRICE[k as keyof MedPouch], 0).toLocaleString('en-US')} tokens, if you had to buy it.` },
  { id: 'thing:isotope_vial', shelf: 'sick', level: 2, tokens: 500, needs: [['antibiotics', 1]], n: 1, name: 'ISOTOPE VIAL', line: `Small, and worth ${template('isotope_vial').value.toLocaleString('en-US')}.`, quip: 'Shaken, not stirred. Never stirred.' }
];
