import { Townsfolk } from '../ai/townsfolk';
import { Band } from './band';
import { Bell } from './bell';
import type { House } from './house';
import type { LootBox } from './loot';
import { CheeseRoll } from './rolling';
import { NightTrain, Railway } from './train';
import type { Offer } from './works';

/** What still goes on in the town of Stillwater: its night train, the cheese rolling, the bell, a band with one member, and a queue. */
export class Town {
  public readonly train: NightTrain;
  private readonly cheese: CheeseRoll;
  private readonly bell: Bell;
  private readonly band: Band;
  private readonly folk: Townsfolk;

  constructor(raid: Railway, house: House, rank: number) {
    this.train = new NightTrain(raid, house);
    this.cheese = new CheeseRoll(raid, house);
    this.bell = new Bell(raid, house);
    this.band = new Band(raid, house);
    this.folk = new Townsfolk(raid, house.bounds, rank);
  }

  public update(dt: number): void {
    this.folk.update(dt);
    this.train.update(dt);
    this.cheese.update(dt);
    this.band.update(dt);
  }

  /** After everybody has moved: what still shakes them. */
  public after(dt: number): void {
    this.bell.update(dt);
  }

  public offers(offer: Offer): void {
    this.train.offers(offer);
    this.cheese.offers(offer);
    this.band.offers(offer);
  }

  public opened(box: LootBox): void {
    this.train.opened(box);
  }

  public dispose(): void {
    for (const x of [this.train, this.cheese, this.bell, this.band]) x.dispose();
  }
}
