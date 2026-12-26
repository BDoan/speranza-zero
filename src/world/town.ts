import { Townsfolk } from '../ai/townsfolk';
import { Band } from './band';
import { Bell } from './bell';
import { Cinema } from './cinema';
import type { LootBox } from './loot';
import { CheeseRoll } from './rolling';
import { Store } from './store';
import { NightTrain, Railway } from './train';
import type { Valley } from './valley';
import type { Offer } from './works';

/** What still goes on in the town of Stillwater: its night train, the cheese rolling, the bell, a band with one member, a queue, its cinema, and its department store. */
export class Town {
  public readonly train: NightTrain;
  private readonly cheese: CheeseRoll;
  private readonly bell: Bell;
  private readonly band: Band;
  private readonly folk: Townsfolk;
  private readonly cinema: Cinema;
  private readonly store: Store;

  constructor(raid: Railway, valley: Valley, rank: number) {
    const { town: house, cinema } = valley;
    this.train = new NightTrain(raid, house);
    this.cheese = new CheeseRoll(raid, house);
    this.bell = new Bell(raid, house);
    this.band = new Band(raid, house);
    this.folk = new Townsfolk(raid, house.bounds, rank);
    this.cinema = new Cinema(raid, cinema, rank);
    this.store = new Store(raid, valley, this.folk, rank);
  }

  public update(dt: number): void {
    this.folk.update(dt);
    this.train.update(dt);
    this.cheese.update(dt);
    this.band.update(dt);
    this.cinema.update(dt);
    this.store.update(dt);
  }

  /** After everybody has moved: what still shakes them. */
  public after(dt: number): void {
    this.bell.update(dt);
  }

  public offers(offer: Offer): void {
    this.train.offers(offer);
    this.cheese.offers(offer);
    this.band.offers(offer);
    this.cinema.offers(offer);
    this.store.offers(offer);
  }

  public opened(box: LootBox): void {
    this.train.opened(box);
    this.store.opened(box);
  }

  public dispose(): void {
    for (const x of [this.train, this.cheese, this.bell, this.band, this.cinema, this.store]) x.dispose();
  }
}
