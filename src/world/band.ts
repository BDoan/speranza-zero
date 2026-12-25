import * as THREE from 'three';
import type { Party } from '../combat/dance';
import type { House } from './house';
import type { Offer, Yard } from './works';

/** The stage on the square: its loudspeakers hang over the middle of its front, and there is a microphone. */
const LOUD = new THREE.Vector3(17.5, -1.6, 133);
const MIKE = new THREE.Vector3(16.5, -5.08, 133.4);
const STREET = -6;
/** Metres on which everybody dances, seconds of music (each song goes round in eight), and how long a cow needs to get her breath back. */
const REACH = 24;
const LONG = 16;
const PAUSE = 55;
const TEMPO = 2;

/**
 * The cow band. The rest of it has gone home, but the drummer has never missed a beat. Whoever says something into
 * the microphone gets a song, and everybody on the square has to dance to it, machines too.
 */
export class Band {
  private party: Party | null = null;
  private wait = 0;
  private songs = 0;

  constructor(
    private raid: Yard,
    private town: House
  ) {
    this.pose(0);
  }

  public offers(offer: Offer): void {
    if (this.party || this.wait > 0) return;
    offer(MIKE, 2.5, 'power', this.songs ? 'ENCORE!' : 'SOUNDCHECK', () => {
      const p = this.raid.player;
      p.start('ONE, TWO …', 0.8, () => this.play(), 1.2);
      p.person.gesture('use', 0.8);
    }, MIKE.clone().setY(MIKE.y + 1.8));
  }

  private play(): void {
    const { raid } = this;
    const { player, sound } = raid;
    this.songs++;
    this.wait = PAUSE;
    sound.play('scratch', LOUD, 0.8, 1.2);
    // Those who live in the next streets come to have a look first.
    raid.noise(MIKE, 60, player, 'thing');
    this.party = raid.gadgets.band(this.songs % 2 ? 'polka' : 'disco', LOUD, STREET, player, REACH, LONG);
    raid.earn(this.songs > 1 ? 20 : 90, this.songs > 1 ? 'Encore' : 'Soundcheck');
    raid.tell(this.songs > 1 ? 'The cow knows two songs. This is the other one.' : 'The cow has been waiting for this.', 'good');
  }

  public update(dt: number): void {
    this.wait -= dt;
    const { party } = this;
    if (!party) return;
    if (party.t < LONG) return this.pose(party.t);
    this.party = null;
    this.pose(0);
    this.raid.sound.play('applause', LOUD, 0.9);
    this.raid.sound.play('cow', LOUD, 0.8);
  }

  /** She drums with everything she has. */
  private pose(t: number): void {
    const cow = this.town.loose.get('drummer');
    if (!cow) return;
    const [, x, y, z] = this.town.data.rows[this.town.data.loose!.drummer];
    const beat = t * TEMPO * Math.PI;
    cow.castShadow = true;
    cow.position.set(x + 0.05 * Math.sin(beat), y + 0.13 * Math.abs(Math.sin(beat)), z);
    cow.rotation.set(0.05 * Math.sin(beat * 2), 0.12 * Math.sin(beat / 2), 0.09 * Math.sin(beat));
  }

  public dispose(): void {
    this.party = null;
    this.pose(0);
  }
}
