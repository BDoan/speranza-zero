import { Townsfolk } from '../ai/townsfolk';
import { Band } from './band';
import { Bell } from './bell';
import { Cinema } from './cinema';
import type { LootBox } from './loot';
import { CheeseRoll } from './rolling';
import { NightTrain, Railway } from './train';
import type { Valley } from './valley';
import type { Offer } from './works';

/** What still goes on in the town of Stillwater: its night train, the cheese rolling, the bell, a band with one member, a queue, and its cinema. */
export class Town {
  public readonly train: NightTrain;
  private readonly cheese: CheeseRoll;
  private readonly bell: Bell;
  private readonly band: Band;
  private readonly folk: Townsfolk;
  private readonly cinema: Cinema;

  constructor(raid: Railway, { town: house, cinema }: Valley, rank: number) {
    this.train = new NightTrain(raid, house);
    this.cheese = new CheeseRoll(raid, house);
    this.bell = new Bell(raid, house);
    this.band = new Band(raid, house);
    this.folk = new Townsfolk(raid, house.bounds, rank);
    this.cinema = new Cinema(raid, cinema, rank);
  }

  public update(dt: number): void {
    this.folk.update(dt);
    this.train.update(dt);
    this.cheese.update(dt);
    this.band.update(dt);
    this.cinema.update(dt);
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
  }

  public opened(box: LootBox): void {
    this.train.opened(box);
  }

  public dispose(): void {
    for (const x of [this.train, this.cheese, this.bell, this.band, this.cinema]) x.dispose();
  }
}
