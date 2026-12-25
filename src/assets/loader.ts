import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = `${import.meta.env.BASE_URL}assets/`;

/** Set by `vite.config.ts`: changes with the files. */
declare const __ASSETS__: string;

/** A copy for somebody else's page carries models, sounds and raw data as text, see `vite.config.ts`. */
const AS_TEXT = import.meta.env.MODE === 'page' ? /\.(glb|bin|ogg)$/ : null;

/** Rough sizes in KB, so the loading bar moves evenly. */
const WEIGHT: Record<string, number> = { glb: 900, webp: 220, png: 40, bin: 60, json: 40 };

export interface LoadProgress {
  done: number;
  total: number;
  failed: string | null;
}

/**
 * Loads the game's files once and keeps them. Some web servers answer a missing file with the start
 * page and "200 OK", so every answer is checked before it is used.
 */
class AssetStore {
  private gltf = new GLTFLoader();
  private files = new Map<string, Promise<unknown>>();
  private listeners = new Set<(p: LoadProgress) => void>();
  private total = 0;
  private done = 0;
  private failed: string | null = null;

  constructor() {
    this.gltf.setMeshoptDecoder(MeshoptDecoder);
  }

  public onProgress(fn: (p: LoadProgress) => void): () => void {
    this.listeners.add(fn);
    fn(this.progress());
    return () => this.listeners.delete(fn);
  }

  public progress(): LoadProgress {
    return { done: this.done, total: Math.max(1, this.total), failed: this.failed };
  }

  private tell(): void {
    const p = this.progress();
    this.listeners.forEach((f) => f(p));
  }

  /** Where the page finds a file by itself. */
  public address(path: string): string {
    return `${BASE}${path}?v=${__ASSETS__}`;
  }

  private async bytes(path: string): Promise<ArrayBuffer> {
    let last: unknown = null;
    const text = !!AS_TEXT?.test(path);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`${BASE}${path}${text ? '.txt' : ''}?v=${__ASSETS__}`);
        const type = r.headers.get('content-type') || '';
        if (!r.ok || type.includes('text/html')) throw new Error(`${path}: ${r.status} ${type}`);
        return text ? fromText(await r.text()) : await r.arrayBuffer();
      } catch (e) {
        last = e;
        await new Promise((ok) => setTimeout(ok, 400 * (attempt + 1)));
      }
    }
    throw last;
  }

  private once<T>(kind: string, path: string, make: (data: ArrayBuffer) => Promise<T> | T): Promise<T> {
    const key = `${kind}:${path}`;
    const known = this.files.get(key);
    if (known) return known as Promise<T>;
    const w = WEIGHT[path.slice(path.lastIndexOf('.') + 1)] ?? 100;
    this.total += w;
    this.tell();
    const p = this.bytes(path)
      .then(make)
      .then((v) => {
        this.done += w;
        this.tell();
        return v;
      })
      .catch((e: unknown) => {
        this.files.delete(key);
        this.total -= w;
        this.failed = path;
        this.tell();
        throw e;
      });
    this.files.set(key, p);
    return p;
  }

  public model(path: string): Promise<GLTF> {
    return this.once('model', path, (b) => this.gltf.parseAsync(b, ''));
  }

  public json<T>(path: string): Promise<T> {
    return this.once('json', path, (b) => JSON.parse(new TextDecoder().decode(b)) as T);
  }

  public binary(path: string): Promise<ArrayBuffer> {
    return this.once('binary', path, (b) => b);
  }

  /** Music and voices come after everything else. The loading bar does not wait for them, and the game runs without. */
  public sound(path: string): Promise<ArrayBuffer> {
    const key = `sound:${path}`;
    let p = this.files.get(key) as Promise<ArrayBuffer> | undefined;
    if (!p) {
      p = this.bytes(path);
      this.files.set(key, p);
      p.catch(() => this.files.delete(key));
    }
    return p;
  }

  /** The decoded picture, drawn into memory so its numbers can be read. */
  public pixels(path: string): Promise<ImageData> {
    return this.once('pixels', path, async (b) => {
      const im = await createImageBitmap(new Blob([b], { type: mime(path) }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(im, 0, 0);
      return g.getImageData(0, 0, im.width, im.height);
    });
  }

  /** The decoded picture in a certain size, or its left (0) or right (1) half. Hand it to the graphics chip once, then it is gone. */
  public picture(path: string, size: number, half?: 0 | 1): Promise<ImageBitmap> {
    return this.once('picture', path, (b) => new Blob([b], { type: mime(path) })).then(async (blob) => {
      const plain: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      const whole = await createImageBitmap(blob, plain);
      const w = half === undefined ? whole.width : whole.width / 2;
      if (w === size && whole.width === size && whole.height === size) return whole;
      const part = await createImageBitmap(whole, (half ?? 0) * w, 0, w, whole.height, { ...plain, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
      whole.close();
      return part;
    });
  }

  public texture(path: string, set: Partial<{ srgb: boolean; repeat: boolean; mips: boolean; aniso: number; red: boolean; flip: boolean; channel: number }> = {}): Promise<THREE.Texture> {
    return this.once('texture', path, async (b) => {
      const im = await createImageBitmap(new Blob([b], { type: mime(path) }), {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
        imageOrientation: set.flip ? 'flipY' : 'none'
      });
      const t = new THREE.Texture(im as unknown as HTMLImageElement);
      t.flipY = false;
      t.colorSpace = set.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (set.red) t.format = THREE.RedFormat;
      t.wrapS = t.wrapT = set.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.generateMipmaps = set.mips !== false;
      t.minFilter = set.mips !== false ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.anisotropy = set.aniso ?? 1;
      t.channel = set.channel ?? 0;
      t.needsUpdate = true;
      return t;
    });
  }
}

function fromText(base64: string): ArrayBuffer {
  const s = atob(base64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

function mime(path: string): string {
  return path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
}

export const assets = new AssetStore();
