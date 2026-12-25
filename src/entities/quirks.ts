import * as THREE from 'three';
import { WeaponPlatformId } from '../types/game';

const share = (x: number, a: number, b: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));
const ease = (x: number): number => x * x * (3 - 2 * x);

/** A marshmallow on its way from white over golden to a piece of coal. */
const RAW = new THREE.Color(1, 1, 1);
const GOLDEN = new THREE.Color(0.9, 0.52, 0.17);
const COAL = new THREE.Color(0.05, 0.035, 0.03);

/**
 * The second thing that moves on a household gun, beside its action: the umbrella that lies ready, the hand of the
 * clock, the marshmallow over the flame, the gull on the tower. Whoever fires the gun says what is going on; left
 * alone, everything idles.
 */
export class Quirk {
  /** There is something left to shoot with. */
  public loaded = true;
  /** Riveter, 0..1: how far the time has run that the rivets still wait. At 1 the clock rings. */
  public fuse = 0;
  /** Breakwater, 0..1: how bright the lamp is. */
  public charge = 0;
  /** Stoker: 0 white, 0.6 golden, 1 coal. */
  public roast = 0;
  /** Hush: 1 = the string is drawn, 0 = it has just let go. */
  public drawn = 1;
  private since = 9;
  private clock = Math.random() * 40;
  private lies = 1;
  private hand = 0;
  /** Seconds since somebody has eaten the marshmallow. */
  private eaten = 9;
  private look = 0;
  private home: THREE.Vector3;

  constructor(
    private gun: WeaponPlatformId,
    public readonly part: THREE.Mesh
  ) {
    this.home = part.position.clone();
  }

  public fired(): void {
    this.since = 0;
    this.drawn = 0;
    this.lies = 0;
  }

  /** Gone in one bite. The next one is already on the fork. */
  public eat(): void {
    this.eaten = 0;
    this.roast = 0;
  }

  /** Where it is, in the world. */
  public at(out: THREE.Vector3): THREE.Vector3 {
    return this.part.getWorldPosition(out);
  }

  public update(dt: number): void {
    const t = (this.clock += dt);
    this.since += dt;
    this.eaten += dt;
    const o = this.part;
    switch (this.gun) {
      case 'hush':
        // The string goes back first, then the next umbrella comes up out of the sock.
        if (this.loaded && this.since > 0.3) this.drawn = Math.min(1, this.drawn + dt / 0.3);
        else if (!this.loaded) this.drawn = this.lies = 0;
        this.lies = this.drawn >= 1 ? Math.min(1, this.lies + dt / 0.2) : 0;
        o.visible = this.lies > 0;
        o.scale.setScalar(Math.max(0.01, ease(this.lies)));
        o.position.y = this.home.y - 0.03 * (1 - ease(this.lies));
        break;
      case 'riveter':
        // One tick a second. With rivets out there it runs once round, and then it runs mad.
        if (this.fuse >= 1) this.hand += 26 * dt;
        else this.hand = this.fuse > 0 ? this.fuse * Math.PI * 2 : (Math.floor(t) % 60) * (Math.PI / 30);
        o.rotation.z = -this.hand;
        break;
      case 'stoker': {
        const k = this.roast / 0.6;
        const paint = o.material as THREE.MeshStandardMaterial;
        if (k < 1) paint.color.lerpColors(RAW, GOLDEN, k * k);
        else paint.color.lerpColors(GOLDEN, COAL, Math.min(1, (this.roast - 0.6) / 0.4));
        const fresh = ease(share(this.eaten, 0.9, 1.25));
        // It swells while it is good, and shrivels when it is not.
        const size = fresh * (1 + 0.22 * Math.min(1, k) - 0.4 * share(this.roast, 0.75, 1));
        o.visible = size > 0.02;
        o.scale.setScalar(Math.max(0.01, size));
        o.rotation.z += dt * 0.6;
        break;
      }
      case 'breakwater': {
        // He looks about, shivers with the lamp below him, and jumps when it goes off.
        if (Math.sin(t * 0.9) > 0.97) this.look = (Math.random() - 0.5) * 1.5;
        const hop = share(this.since, 0, 0.5);
        const up = hop < 1 ? 4 * hop * (1 - hop) : 0;
        const shiver = this.charge ** 2;
        o.position.set(this.home.x + 0.0016 * shiver * Math.sin(t * 71), this.home.y + 0.085 * up + 0.0016 * shiver * Math.abs(Math.sin(t * 63)), this.home.z);
        const goal = this.look * (1 - this.charge) + (hop < 1 ? Math.PI * 2 * ease(hop) : 0);
        o.rotation.y = hop < 1 ? goal : o.rotation.y + (goal - (o.rotation.y % (Math.PI * 2))) * (1 - Math.exp(-7 * dt));
        o.rotation.z = 0.09 * shiver * Math.sin(t * 57) + 0.5 * up * Math.sin(t * 40);
        o.scale.set(1 + 0.1 * up, 1 - 0.16 * shiver + 0.2 * up, 1 + 0.1 * up);
        break;
      }
    }
  }
}
