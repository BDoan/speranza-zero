import * as THREE from 'three';
import { Nav } from '../ai/nav';
import { assets } from '../assets/loader';
import { About, FIRST } from '../audio/quips';
import { Sound } from '../audio/sound';
import { loadOptions, loadTuning, options, saveOptions, tuningText } from '../config/tuning';
import { HANDHELD, Input } from '../controls/input';
import { filesOf, GunFile, GunRack, propsOf, UNUSUAL } from '../entities/guns';
import { loadPeople } from '../entities/people';
import { loadMachines, MachineKind } from '../entities/robots';
import { crumb } from '../entities/things';
import { loadFire } from '../fx/sheet';
import { copyKit, freeKit, gunsOf, insurePrice, put, trophies, worn } from '../systems/armory';
import { fault, faultText, watchFaults, words } from '../systems/faults';
import { pinUp } from '../systems/scrapbook';
import { comeHome, forgetLocal, levelOf, loadLocal, repair, storeLocal } from '../systems/saveGame';
import { has } from '../systems/scrapbook';
import { wanted } from '../systems/stars';
import { boons } from '../systems/works';
import { next } from '../systems/turns';
import { createDefaultProfile, LifterProfile, RaidMode, RaidResultSummary, TraderId, WeaponPlatformId, WeatherCondition } from '../types/game';
import { GAME, letPass, LIFTERS, nextNames } from '../config/names';
import { OWN_GUNS, ownGun } from '../config/ownguns';
import { press } from '../ui/caps';
import { el, money } from '../ui/dom';
import { Doors } from '../ui/doors';
import { collector, loadFinds, photographer, wisher } from '../ui/finds';
import { CloudState, Home } from '../ui/home';
import type { Walk } from '../ui/pages/desk';
import { Shout } from '../ui/pages/shout';
import { RaidHud } from '../ui/raidHud';
import { RaidSheets } from '../ui/raidSheets';
import { Land } from '../ui/map/land';
import { fitLayer, playWith } from '../ui/scale';
import { copyButton, SettingsActions } from '../ui/settings';
import { loadProps } from '../world/props';
import { Valley } from '../world/valley';
import { Camp, Offer } from './camp';
import { Gossip } from './gossip';
import type { Known } from './guest';
import { Lobby, LobbyView } from './lobby';
import { Raid, RAID_SECONDS, VALLEY } from './raid';
import { chipName, Meter } from './meter';
import { Pictures } from './pictures';
import { Detail, DETAIL, Stage } from './stage';

type Mode = 'loading' | 'home' | 'raid';

/** What the cloud module offers. It is only loaded when somebody may be signed in. */
type Cloud = typeof import('../cloud/firebase');

/** Metres above the sea of the home town, as on the signs of the cableway. */
const TOWN = 2140;
/** How long the film is lit, when the player likes the picture as it is meant. */
const EXPOSURE = 1.55;

/** How far a finger or the mouse turns the view in the base: radians for every pixel. */
const DRAG = 0.0055;
/** What a nap was good for. */
const NAPS = [
  'You slept for nine minutes. A new record.',
  'You dreamed of a lift with leg room.',
  'The dog has used your pillow. It is the dog\'s pillow now.',
  'You counted sheep. Three of them were robots.',
  'Your back feels a hundred years old. That is down from a hundred and ten.',
  'You overslept the end of the world. Again.'
];

/** Asks before the page is closed in the middle of a raid. */
const stay = (e: Event): void => e.preventDefault();

const breathe = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));

/** The whole game: loading, home, raids, saving. */
export class Game {
  public readonly stage: Stage;
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(64, 1, 0.08, 2600);
  public readonly sound = new Sound();
  public readonly input: Input;
  public readonly hud: RaidHud;
  public readonly sheets: RaidSheets;
  public readonly home: Home;
  public readonly doors: Doors;
  public readonly meter = new Meter();
  public mode: Mode = 'loading';
  public raid: Raid | null = null;
  public profile: LifterProfile;
  /** Tokens and gear at the last tap at home. */
  private purse = 0;
  private wore: string[] = [];
  /** Test pages step the clock themselves. */
  public manual = false;
  private touched = false;
  private valley!: Valley;
  /** The rest of the valley, that was not needed for the title: on its way, and whether the graphics chip knows it. */
  private rest: Promise<unknown> | null = null;
  private seenAll = false;
  /** What the map of the valley is drawn from. */
  private land: Promise<Land> | null = null;
  private nav!: Nav;
  private rack!: GunRack;
  private lobby!: Lobby;
  /** The base. It comes after the title; until then all pages play in the lobby. */
  private camp: Camp | null = null;
  /** What the open page wants to see. */
  private view: LobbyView = 'title';
  private gossip = new Gossip(this.sound, (who, seconds, text) => {
    (this.camp?.open ? this.camp : this.lobby).talk(who, seconds);
    this.shout.say(who, seconds, text);
  });
  /** The same for the eyes, and whoever is tapped. */
  private shout!: Shout;
  private last = 0;
  private opened = false;
  private faces: Record<string, string> | null = null;
  private pictures!: Pictures;
  /** Pictures of all the guns that are carried in this raid, in the order of `Arms.all`. */
  private armPictures: string[] = [];
  private paused = false;
  private fade = 0;
  private fadeTo = 0;
  private then: (() => void) | null = null;
  /** False while something for the next scene is still on its way. */
  private ready = true;
  private saveWait = 0;
  private cloudWait = 0;
  private cloud: Cloud | null = null;
  private cloudState: CloudState = { name: null, text: '', busy: false, off: import.meta.env.MODE === 'page' || import.meta.env.VITE_NO_CLOUD === '1' };
  private lock: { release(): Promise<void> } | null = null;
  private finished: { s: RaidResultSummary; wait: number } | null = null;
  /** Who has got a picture in the album since the lift went down. */
  private pictured = new Set<string>();
  /** Holds the whole interface, over the picture. */
  private layer = el('div.ui');
  private speed = el('div.speed', { hidden: true });
  /** A cloud save that came in during a raid. */
  private arrived: LifterProfile | null = null;
  private choosing = false;
  /** The save in the cloud has been read since signing in. */
  private cloudKnown = false;
  private pulling = false;
  private account = '';

  constructor(private host: HTMLElement) {
    loadTuning();
    loadOptions();
    const saved = loadLocal();
    this.profile = saved?.profile ?? repair(createDefaultProfile());
    this.touched = !!saved?.touched;
    this.stage = new Stage(host);
    const { layer } = this;
    host.append(layer);
    fitLayer(layer);
    this.input = new Input(this.stage.renderer.domElement);
    playWith(layer, this.input.device);
    this.hud = new RaidHud(layer, this.input);
    this.stage.onDetail = (d) => {
      options.autoDetail = d;
      saveOptions();
      this.valley.setDetail(DETAIL[d].shadow, DETAIL[d].grass);
    };
    this.meter.onSecond = () => {
      if (options.speed) this.speed.textContent = `${this.meter.fps.toFixed(0)} fps · ${Math.round(this.meter.late * 100)} % late · script ${this.meter.script.toFixed(1)} ms · ${this.stage.size} · ${this.stage.detail}`;
    };
    const act: SettingsActions = {
      input: this.input,
      report: () => this.report(),
      apply: () => this.applyOptions(),
      movePads: () => this.hud.edit(() => (this.mode === 'raid' ? this.sheets.again() : this.home.refresh())),
      forgetPads: () => this.hud.forget(),
      click: (kind = 'ui') => this.click(kind)
    };
    this.sheets = new RaidSheets(this.hud.sheets, () => this.raid, {
      ...act,
      pause: (on) => this.pause(on),
      arrow: (on) => (on ? this.input.mouse.free() : this.fighting && this.input.grab()),
      giveUp: () => this.raid?.abort(),
      guns: () => this.armPictures,
      land: () => this.survey()
    });
    this.home = new Home(layer, {
      ...act,
      profile: () => this.profile,
      changed: () => this.changed(),
      deploy: (w, m) => this.deploy(w, m),
      view: (v) => this.look(v),
      weather: (w) => this.lobby?.weather(w),
      dress: (l) => this.lobby?.dress(l, this.profile.hideout.outfit),
      clothe: (name) => this.clothe(name),
      built: (part) => this.camp?.hammer(part),
      drag: (dx, dy) => this.drag(dx, dy),
      walk: () => this.camp && this.stroll,
      portraits: () => (this.faces ??= this.lobby.portraits()),
      talk: (who, line, polite) => this.talk(who, line, polite),
      guest: (name, known) => this.guest(name, known),
      gun: (b) => this.pictures.gun(b),
      piece: (key, gun) => this.pictures.gear(key, gun),
      trip: () => ({ minutes: RAID_SECONDS / 60, lifts: this.valley.data.stations.filter((x) => x.exit).length }),
      cloud: () => this.cloudState,
      signIn: () => void this.signIn(),
      signOut: () => void this.signOut(),
      fullscreen: () => this.fullscreen(true),
      wipe: () => this.wipe()
    });
    this.input.attach(this.home.touch);
    this.stroll.stick = this.input.stick;
    this.shout = new Shout(this.home.touch, () => (this.camp?.open ? this.camp : this.lobby), (who) => (this.lobby.guest.person?.[0] === who ? this.lobby.guest.poke() : this.gossip.poke(who)), (who) => this.gossip.news(who));
    this.doors = new Doors(layer, (kind, loud) => this.sound.play(kind, null, loud));
    layer.append(this.speed);
    this.faults(layer);
    this.input.onButton = (id) => {
      if (this.mode !== 'raid' || !this.raid) return;
      if (id === 'bag' && this.raid.player.alive) this.sheets.bag();
      if (id === 'map' && this.raid.player.alive) this.sheets.map();
      if (id === 'menu') this.sheets.pause();
    };
    this.input.onAct = (act) => (this.mode === 'raid' ? this.sheets.key(act) : 'pass');
    this.input.onLost = () => this.fighting && !this.sheets.isPaused && this.sheets.pause();
    this.input.onDevice = () => this.hands();
    this.applyOptions();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true });
    window.addEventListener('pointerup', () => this.sound.unlock(), { capture: true });
    window.addEventListener('keydown', () => this.sound.unlock(), { capture: true });
    document.addEventListener('fullscreenchange', () => this.unfold());
    document.addEventListener('visibilitychange', () => this.seen(!document.hidden));
    window.addEventListener('pagehide', () => this.save());
  }

  /** Somebody says something, `polite` only if nobody else does. When it is about money, the lifter has the last word. */
  private async talk(who: string, line: string, polite = false): Promise<number> {
    if (polite && this.gossip.busy) return 0;
    const long = await this.gossip.say(who, line);
    if (long && line.startsWith('paid')) this.sound.quips.say('paid', long + 0.3);
    return long;
  }

  /** Somebody comes out of the album. If the player has their gun, they come without. If it is their clothes, they stay at home. */
  private guest(name: string, known: Known): void {
    const { guest } = this.lobby;
    if (this.profile.hideout.outfit === name) {
      if (guest.away) void this.talk(name, 'wear');
      else guest.makeRoom();
      return;
    }
    const own = ownGun(name);
    guest.call(name, known, !own || !trophies(this.profile).includes(own.id));
    // They should not have to wait for their voice.
    if (known !== 'dark') void this.sound.cast.fetch(name);
  }

  /** The lifter puts on the clothes of somebody who was caught, or their own again. */
  private clothe(name?: string): void {
    const { hideout } = this.profile;
    if (name) hideout.outfit = name;
    else delete hideout.outfit;
    // The owner has something to say about that. The lifter has not.
    this.sound.play('equip', null, 0.6);
    this.changed();
    if (name) void this.talk(name, 'wear');
    else this.gossip.hush();
  }

  private click(kind: string): void {
    this.sound.play(kind === 'poor' ? 'deny' : kind === 'pay' ? 'rare' : kind, null, kind === 'ui' || kind === 'back' ? 0.5 : 0.6);
    if (this.mode !== 'home') return;
    // The lifter has something to say about what is bought, put on and sold, and about prices.
    const spent = this.profile.credits < this.purse;
    this.purse = this.profile.credits;
    const { wore } = this;
    this.wore = Object.values(worn(this.profile.loadout));
    // The first time he puts something on, it gets a remark of its own.
    const fresh = kind === 'equip' && !!wore.length && this.wore.find((x) => FIRST[x] && !wore.includes(x));
    if (fresh && this.sound.quips.say('first', 0.25, [FIRST[fresh]])) return;
    const about: About | null = kind === 'equip' ? (spent ? 'bought' : 'fit') : kind === 'scrap' ? 'sold' : kind === 'rare' ? 'paid' : kind === 'poor' ? 'denied' : null;
    if (about) this.sound.quips.say(about, 0.25);
  }

  /** True while the player is down there and alive. */
  private get fighting(): boolean {
    return this.mode === 'raid' && !!this.raid && !this.raid.over && this.raid.player.alive;
  }

  /** Thumbs, a mouse, a gamepad: each has its own signs on the screen. */
  private hands(): void {
    const { device } = this.input;
    playWith(this.layer, device);
    if (this.mode === 'home') this.home.refresh();
    if (this.mode !== 'raid') return;
    if (this.sheets.isOpen) this.sheets.refresh();
    else if (device === 'mouse') this.input.mouse.need();
    else this.input.mouse.free();
  }

  // ------------------------------------------------------------------ loading

  /** Loads everything. `tell` gets 0..1 for the loading bar. */
  public async load(tell: (share: number) => void): Promise<void> {
    void loadFinds();
    let files = 0;
    let sounds = 0;
    const show = (rest = 0): void => tell(Math.min(1, files * 0.78 + sounds * 0.12 + rest));
    const off = assets.onProgress((p) => {
      files = Math.max(files, p.done / Math.max(p.total, 60_000 / 6));
      show();
    });
    const guns = GunRack.load().then(async (r) => {
      await r.need([...gunsOf(this.profile.loadout).flatMap(filesOf), 'sidearms', 'gadgets', 'paint']);
      return r;
    });
    const parts = Promise.all([Valley.load(this.stage.renderer), guns, loadPeople(), loadMachines(), loadProps(), loadFire()]);
    const noises = this.sound.prepare(breathe, (k) => {
      sounds = k;
      show();
    });
    const [valley, rack] = await parts;
    off();
    files = 1;
    show();
    this.valley = valley;
    this.rack = rack;
    const d = DETAIL[this.stage.detail];
    valley.setDetail(d.shadow, d.grass);
    this.scene.add(valley.group);
    this.scene.environment = valley.environment;
    await breathe();
    this.nav = new Nav(valley.solids);
    this.lobby = new Lobby(valley, rack, this.scene, this.stage);
    this.lobby.onThrow = (big, seconds) => this.gossip.cheer(big, seconds);
    this.lobby.guest.onSay = (who, line) => void this.talk(who, line);
    this.lobby.guest.busy = () => this.gossip.busy;
    this.lobby.guest.onSound = (id, vol, rate) => this.sound.play(id, null, vol, rate);
    await noises;
    sounds = 1;
    show(0.03);
    await breathe();
    await this.rehearse(() => show(0.07));
    this.lobby.prepare();
    this.faces = this.lobby.portraits();
    // Down there the guns of the others are seen as well.
    this.pictures = new Pictures(this.stage, this.scene, rack, () => ['gadgets', 'sidearms', ...gunsOf(this.profile.loadout).flatMap(filesOf), ...(this.mode === 'raid' ? [...rack.around, ...this.raid!.player.arms.all.flatMap((g) => propsOf(g.build))] : [])]);
    this.hud.pictureOf = (key) => this.pictures.gear(key, this.profile.loadout.weapon.platform);
    // Who has never come home finds only new things, and has enough to look at.
    collector((id) => !this.profile.raidsCompleted || has(this.profile, id));
    wisher((i) => wanted(this.profile, i));
    photographer((key) => {
      if (!key.startsWith('gun:')) return this.pictures.gear(key, this.profile.loadout.weapon.platform);
      const kit = freeKit();
      put(kit, key);
      return this.pictures.gun(kit.weapon);
    });
    // The band and the wisecracks may come later, and so may the inside of the dam.
    void this.sound.fetch();
    void this.fetchRest();
    tell(1);
  }

  private fetchRest(): Promise<unknown> {
    return (this.rest ??= this.valley.rest().then(() => this.settle()).catch((e: unknown) => {
      // The next raid tries again.
      this.rest = null;
      fault(words(e));
    }));
  }

  /** The base is there: from now on everybody lives in it. */
  private settle(): void {
    const { base } = this.valley;
    if (!base || this.camp) return;
    this.camp = new Camp(this.valley, base, this.scene, this.sound);
    this.camp.furnish(this.profile);
  }

  /** Draws one of everything behind the loading picture, so that the first fight does not stutter. */
  private async rehearse(tell: () => void): Promise<void> {
    // Two whose own guns are here already.
    letPass(2, (name) => !UNUSUAL.includes(ownGun(name)!.gun));
    const raid = this.makeRaid('clear', 'pvpve', true);
    const p = raid.player.pos;
    const none = this.input.controls;
    raid.update(1 / 30, none, this.camera);
    const at = new THREE.Vector3();
    (['skitter', 'shrike', 'cinder', 'wrecker', 'mauler', 'bulwark'] as MachineKind[]).forEach((k, i) => {
      const f = raid.addWarden(k, at.set(p.x - 6 + i * 2.4, 0, p.z - 12));
      f?.pos.set(p.x - 5 + i * 2, p.y - 1, p.z - 9);
    });
    raid.addSquad('hostile', 2, at.set(p.x, 0, p.z - 10));
    tell();
    await breathe();
    const w = this.stage.scale;
    this.stage.scale = 0.25;
    this.stage.resize();
    raid.fx.explosion(at.set(p.x, p.y, p.z - 7), 1);
    raid.fx.wreck(at, 1);
    raid.gadgets.sample(at.clone());
    raid.knacks.sample(at.clone());
    const bit = crumb(at);
    this.scene.add(bit);
    for (let i = 0; i < 2; i++) {
      raid.update(1 / 30, none, this.camera);
      this.stage.render(this.scene, this.camera, 0);
      this.valley.afterRender();
      await breathe();
    }
    this.stage.scale = w;
    this.stage.resize();
    this.scene.remove(bit);
    raid.dispose();
  }

  /** Shows the moving picture behind the title. */
  public start(): void {
    this.mode = 'home';
    this.lobby.enter('clear');
    this.lobby.dress(this.profile.hideout.kit === 'own' ? this.profile.loadout : freeKit(), this.profile.hideout.outfit);
    this.lobby.show('title');
    this.last = performance.now();
    let shown = this.last;
    let gap = 1000 / 60;
    const frame = (t: number): void => {
      requestAnimationFrame(frame);
      // Time between two pictures of this screen. One late picture does not make it a slower screen.
      const wait = t - shown;
      shown = t;
      gap = wait < gap ? wait : gap + (Math.min(wait, 40) - gap) * 0.02;
      // About 60 pictures a second keep the phone cool: a 120 Hz screen shows every second one.
      if (HANDHELD && !options.fast && gap < 9.6 && t - this.last < 1000 / 60 - 3) return;
      const dt = Math.min(0.25, Math.max(0, (t - this.last) / 1000));
      this.last = t;
      if (this.manual) return;
      const begin = performance.now();
      this.step(dt, true);
      const goal = options.fast ? 1 / 90 : 1 / 48;
      this.meter.tick(dt, performance.now() - begin, goal);
      // Fewer dots do not help when it is the script that takes too long.
      if (options.detail === 'auto' && this.meter.script < goal * 700) this.stage.pace(dt, goal);
    };
    requestAnimationFrame(frame);
    if (!this.cloudState.off) setTimeout(() => void this.watchCloud(), 1200);
  }

  /** Lets the player in: the camera flies down the rope to the lifter, and the menus come up. */
  public open(quick = false): void {
    if (this.opened) return;
    this.opened = true;
    this.rumors();
    this.gossip.prepare();
    if (quick) {
      this.lobby.settle();
      this.home.show('raid');
    } else if (options.shakeOff) {
      this.through(() => {
        this.lobby.settle();
        this.home.show('raid');
      });
    } else {
      this.click('lever');
      this.sound.play('bell', null, 0.5);
      // Off first: the cabin stays up on the rope until the camera has gone through the station.
      this.lobby.fly(this.camera, () => this.home.show('raid'));
      this.home.wait('raid');
    }
  }

  // ------------------------------------------------------------------ every frame

  public step(dt: number, draw: boolean): void {
    this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt * 3.2);
    if (this.then && this.ready && this.fade === this.fadeTo) {
      const f = this.then;
      this.then = null;
      f();
    }
    if (this.saveWait > 0 && (this.saveWait -= dt) <= 0) this.save();
    if (this.cloudWait > 0 && (this.cloudWait -= dt) <= 0) void this.push();
    try {
      if (this.mode === 'raid' && this.raid) this.raidStep(dt);
      else if (this.mode === 'home') {
        this.atHome(Math.min(dt, 0.1));
        this.stage.fade = this.camp?.open ? this.fade : Math.max(this.fade, this.lobby.dip);
      }
      this.doors.update(dt);
      this.sound.update(dt);
    } catch (e) {
      // One broken part must not freeze the picture.
      console.error(e);
      fault(words(e));
    }
    if (!draw || this.mode === 'loading') return;
    this.stage.render(this.scene, this.camera, this.raid?.time ?? performance.now() / 1000);
    this.valley.afterRender();
  }

  /** What the player can do on a walk in the base. */
  private stroll: Walk = {
    offers: () => (this.camp?.open ? this.camp.offers() : []),
    stick: { active: false, ox: 0, oy: 0, dx: 0, dy: 0 },
    strolls: () => !!this.camp?.strolls,
    act: (o) => this.act(o),
    trick: (t) => this.camp?.trick(t)
  };

  private act(o: Offer): void {
    const { camp } = this;
    if (!camp?.walking) return;
    if (o.act === 'pet') camp.stroke();
    else if (o.act === 'ball') camp.throwBall();
    else if (o.act === 'talk') this.gossip.poke(o.who!);
    else if (o.act === 'bed') {
      this.click('back');
      this.through(() => this.home.toast(NAPS[next('nap', NAPS.length)]), new Promise((ok) => setTimeout(ok, 900)));
    }
  }

  /** Shows what the open page is about: in the base, or in the lobby in front of the station. Between the two it gets dark for a moment. */
  private look(v: LobbyView): void {
    this.view = v;
    const { camp, lobby } = this;
    if (!lobby) return;
    const there = !!camp?.shows(v);
    if (there === !!camp?.open) {
      if ((there ? camp! : lobby).show(v)) this.gossip.hush();
      return;
    }
    this.gossip.hush();
    this.through(() => this.move());
  }

  /** Everybody goes to where the open page plays. */
  private move(): void {
    const camp = this.camp!;
    const there = this.mode === 'home' && camp.shows(this.view);
    camp.furnish(this.profile);
    if (there && !camp.open) camp.enter(this.lobby.lend(camp.group), this.view);
    else if (!there && camp.open) {
      camp.leave();
      this.lobby.gather();
      this.lobby.show(this.view);
      this.lobby.settle();
    }
  }

  private drag(dx: number, dy: number): void {
    if (!this.camp?.open) this.lobby?.drag(dx);
    // On a walk the thumbs have the stick, and look about by themselves.
    else if (!this.camp.walking || this.input.device === 'mouse') this.camp.look(dx * DRAG, dy * -DRAG);
  }

  /** The lobby, and the people in it who talk. */
  private atHome(dt: number): void {
    const { beat } = this.sound.score;
    const { lobby, camp, shout, gossip } = this;
    const walks = !!camp?.walking && this.home.walking && !this.fadeTo;
    if (walks !== this.input.active) this.input.setActive(walks, true);
    this.home.tick();
    if (camp?.open) {
      const c = this.input.poll(dt);
      if (c.use) this.home.press(0);
      else if (c.talk) this.home.press(1);
      camp.update(dt, this.camera, walks ? c : null, this.home.stage(), beat);
      this.input.done();
      shout.update(dt, this.home.free(), camp.walking && !gossip.talking && !this.sound.quips.talking, gossip.thinks);
      gossip.update(dt, { where: camp.where, ready: false, watched: false, beat, sees: (who) => shout.sees(who) });
      return;
    }
    lobby.update(dt, this.camera, this.home.stage(), beat);
    shout.update(dt, this.home.free(), lobby.ready && !gossip.talking && !this.sound.quips.talking, gossip.thinks);
    gossip.update(dt, { where: lobby.where, ready: lobby.ready, watched: lobby.caught, beat, sees: (who) => shout.sees(who) });
  }

  private raidStep(dt: number): void {
    const r = this.raid!;
    // While the browser still has the mouse nobody can look about: the valley waits.
    const away = this.input.away && this.fighting && !this.sheets.isOpen;
    this.hud.wait(away);
    if (!this.paused && !away) {
      const c = this.input.poll(dt);
      if (this.sheets.isOpen) {
        c.fire = c.aim = c.hit = c.heal = c.use = false;
        c.toss = null;
      }
      r.update(dt, c, this.camera);
      this.input.done();
      this.hud.update(r.hud, dt);
      this.sheets.update();
      this.hud.root.classList.toggle('busy', this.sheets.isOpen);
      if (this.raid !== r) return;
    } else this.input.rest();
    if (r.player.alive && r.fade > 0) {
      // Safe in the cabin: its doors shut on the valley and open at home.
      this.doors.shut({ way: 'GOING UP', place: GAME.town.toUpperCase(), from: r.height ?? VALLEY, to: TOWN }, () => undefined, { until: () => this.mode === 'home' });
      this.stage.fade = this.fade;
    } else this.stage.fade = Math.max(r.over ? 1 : r.fade, this.fade);
    if (this.finished) {
      this.finished.wait -= dt;
      if (this.finished.wait <= 0) this.endRaid();
    }
  }

  // ------------------------------------------------------------------ home and raid

  /** Goes dark, waits for what is still needed, but not forever, and lights up again after `act`. */
  private through(act: () => void, need: Promise<unknown> = Promise.resolve()): void {
    this.fadeTo = 1;
    this.ready = false;
    void Promise.race([need, new Promise((ok) => setTimeout(ok, 7000))]).then(() => (this.ready = true));
    this.then = () => {
      act();
      this.fadeTo = 0;
    };
  }

  /**
   * Finds out which unusual guns come along next time: those of the first in line, so that everybody carries their own. Whose
   * gun is not among them waits for another day. All of it is fetched while there is time, with the odd parts and what is thrown.
   */
  private rumors(): void {
    this.rack.robbed = trophies(this.profile);
    const may: readonly WeaponPlatformId[] = this.profile.level < 3 ? ['twiceshy', 'bellringer', 'sawtooth', 'riveter'] : UNUSUAL;
    const gun = (name: string): WeaponPlatformId => ownGun(name)!.gun;
    // The Concierge is always there.
    const pool = new Set<WeaponPlatformId>(['bellringer']);
    for (const g of nextNames(LIFTERS.length).map(gun)) if (pool.size < 3 && may.includes(g)) pool.add(g);
    letPass(14, (name) => !UNUSUAL.includes(gun(name)) || pool.has(gun(name)));
    this.rack.around = [...pool, 'plain', 'oddities', 'gadgets', 'paint'];
    // Nobody but the player brings a bus.
    void this.rack.need(this.rack.around).then(() => this.rack.need(['tricks']));
  }

  private makeRaid(weather: WeatherCondition, mode: RaidMode, rehearsal = false): Raid {
    const p = this.profile;
    const own = p.hideout.kit === 'own';
    const pin = (name: string): void => {
      pinUp(p, name);
      this.pictured.add(name);
    };
    return new Raid(
      this.valley,
      this.nav,
      this.rack,
      this.sound,
      this.stage,
      this.scene,
      { loadout: own ? copyKit(p.loadout) : freeKit(), pouch: p.securePouch, weather, mode, rank: p.level, free: !own, outfit: p.hideout.outfit, boons: boons(p), known: p.hideout.met, first: !p.raidsCompleted },
      {
        onOpen: (b) => this.sheets.loot(b),
        onFeed: (t, k) => rehearsal || this.hud.feed(t, k),
        onHit: (k) => this.hud.hit(k),
        onMeet: (name) => {
          const { met = [] } = p.hideout;
          if (rehearsal || met.includes(name)) return met.length;
          p.hideout.met = [...met, name];
          pin(name);
          return met.length + 1;
        },
        onCaught: (name) => {
          const { met, caught = [] } = p.hideout;
          if (rehearsal || caught.includes(name)) return 0;
          p.hideout.met = [...new Set(met).add(name)];
          p.hideout.caught = [...caught, name];
          pin(name);
          return caught.length + 1;
        },
        onArm: () => this.showArms(),
        onFinished: (s) => {
          this.finished = { s, wait: 0.35 };
          this.sheets.close();
        }
      }
    );
  }

  /** Pictures of the guns the player has. The screen shows the one in the hands and the one that comes next. */
  private showArms(): void {
    const { all, back } = this.raid!.player.arms;
    void Promise.all(all.map((g) => this.pictures.gun(g.build))).then((list) => {
      this.armPictures = list;
      this.hud.arm(list[all.findIndex((g) => g.held)], list[all.findIndex((g) => g.build === back)] ?? '');
    });
  }

  private deploy(weather: WeatherCondition, mode: RaidMode): void {
    if (this.then || this.doors.busy) return;
    const p = this.profile;
    if (p.hideout.kit !== 'own') p.loadout.insured = false;
    else if (p.loadout.insured) {
      const cost = insurePrice(p.loadout);
      if (p.credits >= cost) p.credits -= cost;
      else p.loadout.insured = false;
    }
    this.rack.robbed = trophies(p);
    // Now and then somebody comes to see who has got their clothes.
    const { outfit } = p.hideout;
    if (outfit && Math.random() < 0.5) letPass(1, (name) => name === outfit);
    // Whoever has lost their gun to the player has heard who it was, and is on the next lift.
    const owner = p.hideout.kit === 'own' && OWN_GUNS[gunsOf(p.loadout).find((w) => w.own)?.own ?? '']?.who;
    if (owner) letPass(1, (name) => name === owner);
    this.click('lever');
    this.gossip.hush();
    this.gossip.away = true;
    this.sound.quips.say('leave', 0.5);
    this.input.grab();
    this.fullscreen(false);
    if (this.input.device !== 'touch') window.addEventListener('beforeunload', stay);
    void this.stayAwake();
    this.changed();
    const mine = gunsOf(p.loadout);
    const files = [...this.rack.around, 'sidearms' as const, ...mine.flatMap(filesOf), ...mine.flatMap(propsOf)];
    const guns = this.rack.need(files).then(() => this.unpack(files));
    // A raid without a map is better than none.
    const need = Promise.all([guns, this.fetchRest(), this.survey().catch(() => null)]);
    const trip = { way: 'GOING DOWN', place: GAME.map.toUpperCase(), from: TOWN, to: VALLEY };
    this.doors.shut(trip, () => {
      this.home.hide();
      this.input.setActive(false);
      if (this.camp?.open) {
        this.camp.leave();
        this.lobby.gather();
      }
      this.lobby.leave(this.camera);
      this.pictured.clear();
      this.raid = this.makeRaid(weather, mode);
      if (!this.seenAll && this.valley.complete) this.display();
      // The doors open on a cabin that still hangs above the valley.
      trip.to = this.raid.height ?? VALLEY;
      this.mode = 'raid';
      this.paused = false;
      this.meter.begin();
      this.hud.show(true);
      this.armPictures = [];
      this.showArms();
      this.hud.tips(this.profile);
      this.input.setActive(true);
    }, { need, patience: 20_000 });
  }

  /** Behind the shut doors the graphics chip gets to know the inside of the hotel and the dam, or it would stop for that at the first look through a door. */
  private display(): void {
    this.seenAll = true;
    const { scale } = this.stage;
    this.stage.scale = 0.25;
    this.stage.resize();
    this.valley.display(() => this.stage.render(this.scene, this.camera, 0));
    this.valley.afterRender();
    this.stage.scale = scale;
    this.stage.resize();
  }

  /** Shows the graphics chip the guns of this raid, and paints those of the first rivals while nobody is looking. */
  private async unpack(files: GunFile[]): Promise<void> {
    const { renderer } = this.stage;
    this.rack.show(files, renderer);
    for (const name of nextNames(10)) {
      const t = this.rack.paint(name);
      if (!t) continue;
      renderer.initTexture(t);
      await breathe();
    }
  }

  private survey(): Promise<Land> {
    this.land ??= Land.of(this.valley);
    return this.land;
  }

  private endRaid(): void {
    const { s } = this.finished!;
    this.finished = null;
    this.input.setActive(false);
    window.removeEventListener('beforeunload', stay);
    this.sheets.close();
    this.hud.show(false);
    this.raid!.dispose();
    this.raid = null;
    this.rack.clear();
    this.mode = 'home';
    this.gossip.away = false;
    this.fade = s.outcome === 'EXTRACTED' ? 0 : 1;
    this.fadeTo = 0;
    const { level } = this.profile;
    const h = comeHome(this.profile, s, [...this.pictured]);
    if (this.profile.level > level) this.sound.quips.say('level', 2.2);
    else if (h.won) this.sound.quips.say('back', 1.1);
    this.changed();
    void this.logRaid(s);
    this.rumors();
    this.lobby.enter('clear');
    this.camp?.arrive();
    this.home.after(h);
    if (this.arrived) {
      const p = this.arrived;
      this.arrived = null;
      this.merge(p);
    }
    void this.lock?.release().catch(() => undefined);
    this.lock = null;
  }

  private pause(on: boolean): void {
    this.paused = on;
    // Some browsers leave the full screen together with the mouse.
    if (!on && this.fighting && this.input.device !== 'touch') this.fullscreen(false);
    this.hud.root.classList.toggle('held', on);
    this.input.release();
    this.sound.pause(on && document.hidden);
    this.sound.mute(on);
  }

  private seen(on: boolean): void {
    if (on) {
      this.sound.pause(false);
      this.last = performance.now();
      if (this.mode === 'raid') void this.stayAwake();
      return;
    }
    this.save();
    if (this.mode === 'raid' && this.raid && !this.raid.over && !this.sheets.isPaused) this.sheets.pause();
    this.sound.pause(true);
  }

  private resize(): void {
    this.stage.resize();
    // The town sets this every frame; in a raid nothing else does when the phone is folded or turned.
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    fitLayer(this.layer);
    this.hud.fit();
    this.lobby?.settle();
    if (this.mode === 'home') this.home.refresh();
  }

  private applyOptions(): void {
    this.sound.apply();
    this.speed.hidden = !options.speed;
    this.stage.exposure = EXPOSURE * options.bright;
    const d: Detail = options.detail === 'auto' ? options.autoDetail : options.detail;
    if (d !== this.stage.detail) {
      this.stage.setDetail(d);
      this.valley?.setDetail(DETAIL[d].shadow, DETAIL[d].grass);
    } else if (options.detail !== 'auto' && this.stage.scale !== 1) {
      this.stage.scale = 1;
      this.stage.resize();
    }
    this.hud?.fit(true);
  }

  /** What to tell whoever works on the game: how it runs here, and what was changed by feel. */
  private report(): string {
    const s = this.stage;
    return [
      tuningText(),
      '',
      `Picture: ${s.size} on ${window.innerWidth}×${window.innerHeight} at ${+(window.devicePixelRatio || 1).toFixed(2)}, ${options.detail === 'auto' ? 'auto, now ' : ''}${s.detail} ${Math.round(s.scale * 100)} %${options.fast ? ', 120 wanted' : ''}`,
      `Speed: ${this.meter.summary()}`,
      `Chip: ${chipName(s.renderer.getContext())}`,
      faultText()
    ].join('\n');
  }

  /** Tells the player when something breaks, and offers the details to paste into the chat. */
  private faults(host: HTMLElement): void {
    const pill = copyButton(`Something went wrong. ${press(true)} to copy the details`, { click: () => this.click('ui'), report: () => this.report() }, '.fault', (ok) => {
      if (ok) setTimeout(() => (pill.hidden = true), 1500);
    });
    pill.hidden = true;
    host.append(pill);
    watchFaults(
      () => (this.mode === 'raid' && this.raid ? `raid, ${Math.round(this.raid.time)} s, ${this.raid.setup.weather}, ${this.stage.detail} ${this.stage.size}` : this.mode === 'loading' ? 'loading' : ''),
      () => (pill.hidden = false)
    );
  }

  private fullscreen(asked: boolean): void {
    const e = document.documentElement;
    if (document.fullscreenElement) {
      if (asked) void document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (!asked && !HANDHELD && (!options.full || window.matchMedia('(display-mode: fullscreen)').matches)) return;
    // The mouse first, if it was asked for: going to the full screen uses the click up.
    void this.input.mouse.answered.then(() => {
      this.input.calm();
      void e.requestFullscreen?.({ navigationUI: 'hide' }).then(() => this.input.keepEsc()).catch(() => undefined);
    });
  }

  /** On a computer Esc belongs to the game while it fills the screen. Whoever leaves that all the same wants it so. */
  private unfold(): void {
    if (document.fullscreenElement || !this.input.hasEsc) return;
    this.input.hasEsc = false;
    options.full = false;
    saveOptions();
  }

  /** The screen may not go dark in the middle of a raid. */
  private async stayAwake(): Promise<void> {
    try {
      const nav = navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } };
      this.lock = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      this.lock = null;
    }
  }

  // ------------------------------------------------------------------ saving

  private changed(): void {
    this.touched = true;
    this.profile.level = levelOf(this.profile.xp);
    this.profile.updatedAt = new Date().toISOString();
    this.saveWait = 0.4;
    if (this.cloudState.name) this.cloudWait = 4;
    this.camp?.furnish(this.profile);
  }

  private save(): void {
    this.saveWait = 0;
    if (this.touched && !storeLocal(this.profile, true)) this.cloudState.text = 'This browser keeps nothing: progress is lost when the page closes.';
  }

  private wipe(): void {
    forgetLocal();
    const owner = this.cloudState.name ? this.account : undefined;
    this.profile = repair(createDefaultProfile(owner));
    this.touched = false;
    if (owner && this.cloudKnown) this.cloudWait = 0.5;
    this.click('back');
    this.home.show('raid');
    this.home.toast('A new beginning');
  }

  private async module(): Promise<Cloud | null> {
    if (import.meta.env.MODE === 'page' || this.cloudState.off) return null;
    try {
      this.cloud ??= await import('../cloud/firebase');
      return this.cloud;
    } catch {
      return null;
    }
  }

  private say(text: string): void {
    this.cloudState.text = text;
    this.home.refresh();
  }

  private async watchCloud(): Promise<void> {
    const c = await this.module();
    c?.watchAccount((u) => {
      this.cloudState.name = u ? u.displayName || 'your account' : null;
      this.cloudKnown = false;
      this.home.refresh();
      if (u) void this.pull(u.uid);
    });
  }

  /** Reads the save in the cloud. Until that has worked nothing is written there, so that an older game is never lost. */
  private async pull(uid = this.account): Promise<void> {
    this.account = uid;
    if (this.pulling) return;
    this.pulling = true;
    const c = await this.module();
    try {
      const p = await c!.readCloudSave();
      if (uid !== this.account) {
        // Someone else signed in while this was read.
        this.pulling = false;
        return this.pull();
      }
      this.cloudKnown = true;
      this.say('');
      if (p) this.merge(p);
      else {
        // Nothing there yet: this game becomes the one of this account.
        this.profile.ownerId = uid;
        this.changed();
        this.cloudWait = 0.5;
      }
    } catch {
      this.say('The cloud save cannot be reached right now. Your progress is safe on this device.');
      this.cloudWait = 30;
    }
    this.pulling = false;
  }

  /** The cloud holds a save too. Two games of one player: the newer one. Two different games: the player says which. */
  private merge(p: LifterProfile): void {
    if (this.mode !== 'home') {
      this.arrived = p;
      return;
    }
    const mine = this.profile;
    const begun = (x: LifterProfile): boolean => x.xp > 0 || x.raidsCompleted + x.raidsKia > 0;
    const keepMine = (): void => {
      mine.ownerId = p.ownerId;
      this.changed();
      this.cloudWait = 0.5;
    };
    const takeCloud = (): void => {
      this.profile = repair(p);
      this.touched = true;
      this.save();
      this.home.refresh();
    };
    if (mine.ownerId === p.ownerId) return Date.parse(mine.updatedAt) >= Date.parse(p.updatedAt) ? keepMine() : takeCloud();
    if (!begun(mine)) return takeCloud();
    if (!begun(p)) return keepMine();
    this.choosing = true;
    const line = (x: LifterProfile): string => `Level ${levelOf(x.xp)}, ${money(x.credits)} tokens, ${x.raidsCompleted} raids survived`;
    this.home.ask('TWO SAVED GAMES', 'This phone and the cloud each hold a game of yours. Which one do you want to go on with? The other one is replaced.', [
      { label: `THE ONE ON THIS ${HANDHELD ? 'PHONE' : 'COMPUTER'}`, sub: line(mine) },
      { label: 'THE ONE FROM THE CLOUD', sub: line(p) }
    ], (n) => {
      this.choosing = false;
      if (n === 0) keepMine();
      else takeCloud();
    });
  }

  private async push(): Promise<void> {
    if (!this.cloudState.name || this.choosing || this.arrived) return;
    if (!this.cloudKnown) return this.pull();
    const c = await this.module();
    try {
      await c?.saveProfileToCloud(this.profile);
    } catch {
      this.cloudState.text = 'The cloud save did not work just now. Your progress is safe on this device.';
    }
  }

  private async logRaid(s: RaidResultSummary): Promise<void> {
    if (!this.cloudState.name) return;
    const c = await this.module();
    try {
      await c?.recordRaidLogToCloud({ mapId: s.mapId, mode: s.mode, outcome: s.outcome, durationSec: s.durationSec, lootValue: s.lootValue, arcKills: s.arcKills, rivalKills: s.rivalKills, trucesFormed: s.trucesFormed });
    } catch {
      // The list of raids is only a nicety.
    }
  }

  private async signIn(): Promise<void> {
    this.cloudState.busy = true;
    this.home.refresh();
    const c = await this.module();
    const r = await c?.signInWithGoogle();
    this.cloudState.busy = false;
    if (r?.user) {
      this.cloudState.name = r.user.displayName || 'your account';
      this.say('');
    } else this.say(r?.errorMessage ?? 'Signing in did not work.');
  }

  private async signOut(): Promise<void> {
    await (await this.module())?.signOutLifter();
    this.cloudState.name = null;
    this.say('');
  }
}
