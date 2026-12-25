import * as THREE from 'three';
import { assets } from '../assets/loader';
import type { Sound } from './sound';

/** Written by tools/audio/voices.py: where each line begins in its speaker's file, how many bytes it has, and how many seconds. */
type Places = Record<string, Record<string, [number, number, number]>>;

/** A line that is being spoken. */
export interface Speech {
  stop(): void;
}

/** The name of the file somebody's lines are in. */
const fileOf = (name: string): string => name.toLowerCase().replace(/^(dr\.|the) /, '');

/**
 * A voice of their own for everybody in the valley. The lines of one person are in one file, which is fetched when they
 * are about to turn up. They stay packed: a line is unpacked when it is spoken, and gone when it is over.
 */
export class Voices {
  private places: Places | null = null;
  private files = new Map<string, ArrayBuffer>();
  private wanted = new Map<string, Promise<void>>();
  /** Lines that are unpacked already, by file and line. */
  private opened = new Map<string, AudioBuffer>();

  constructor(private sound: Sound) {}

  /** Gets somebody's lines while there is time. Done when they are here, or cannot be had. */
  public fetch(name: string): Promise<void> {
    const id = fileOf(name);
    let way = this.wanted.get(id);
    if (!way) {
      way = this.get(id).catch((e: unknown) => {
        this.wanted.delete(id);
        console.warn(`No voice for ${name}`, e);
      });
      this.wanted.set(id, way);
    }
    return way;
  }

  private async get(id: string): Promise<void> {
    this.places ??= await assets.json<Places>('voices/voices.json');
    if (this.places[id]) this.files.set(id, await assets.sound(`voices/${id}.ogg`));
  }

  /** Unpacks all lines of somebody, for those that have to come at an exact moment. Only for a few short ones. */
  public async open(name: string): Promise<void> {
    const id = fileOf(name);
    const file = this.files.get(id);
    for (const [line, [at, n]] of Object.entries((file && this.places?.[id]) ?? {})) this.opened.set(`${id}.${line}`, await this.sound.unpack(file!.slice(at, at + n)));
  }

  /** Shouts an unpacked line at this moment on the clock of the sound. */
  public shout(name: string, line: string, when: number, volume = 1): void {
    const b = this.opened.get(`${fileOf(name)}.${line}`);
    if (b) this.sound.shout(b, volume, when);
  }

  /** How many seconds a line takes; nothing when nobody has recorded it, or when it is not here yet. */
  public long(name: string, line: string): number {
    const id = fileOf(name);
    return this.files.has(id) ? (this.places?.[id]?.[line]?.[2] ?? 0) : 0;
  }

  /** Speaks a line. `p` is where the speaker is, now and later on; without it they are right beside you. `pitch`: how high, and how fast. */
  public say(name: string, line: string, p: THREE.Vector3 | null, volume = 1, pitch = 1): Speech {
    const id = fileOf(name);
    const file = this.files.get(id);
    const place = this.places?.[id]?.[line];
    let speech: Speech | null = null;
    let over = !file || !place;
    if (file && place) {
      void this.sound
        .unpack(file.slice(place[0], place[0] + place[1]))
        .then((b) => {
          if (!over) speech = this.sound.speak(b, p, volume, pitch);
        })
        .catch((e: unknown) => console.warn(`${name}: ${line}`, e));
    }
    return {
      stop: () => {
        over = true;
        speech?.stop();
      }
    };
  }
}
