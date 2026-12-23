/**
 * Typed access to processed images (src/generated/images.json, written by
 * `npm run images`). Sections ask for images by the ID their source
 * file begins with ("C01", "E01"); for an ID that is not there `getImage`
 * returns null, and its slot shows a placeholder instead.
 */
import manifest from '../generated/images.json';

type ImageFormat = 'avif' | 'webp';

export interface ImageEntry {
  file: string;
  source: string;
  profile: 'character' | 'scene' | 'ground' | 'overlay' | 'object';
  width: number;
  height: number;
  alpha: boolean;
  widths: number[];
  formats: ImageFormat[];
  lqip: string;
  hash: string;
}

const images = manifest as Record<string, ImageEntry>;
const BASE = `${import.meta.env.BASE_URL}img/`;

export function getImage(id: string): ImageEntry | null {
  return images[id] ?? null;
}

export function imageUrl(entry: ImageEntry, width: number, format: ImageFormat = 'webp'): string {
  return `${BASE}${entry.file}-${width}.${format}`;
}

function imageSrcset(entry: ImageEntry, format: ImageFormat): string {
  return entry.widths.map((w) => `${imageUrl(entry, w, format)} ${w}w`).join(', ');
}

/** Learned from the first picture the browser picked: it takes AVIF. */
let takesAvif = false;

/**
 * The file a <picture> of this width shows, for WebGL textures: the same
 * picture is then downloaded once for the page and the stage together.
 * Right once the first screen's pictures are in.
 */
export function pictureUrl(entry: ImageEntry, width: number): string {
  return imageUrl(entry, width, takesAvif && entry.formats.includes('avif') ? 'avif' : 'webp');
}

/** Smallest available width that covers the target size in device pixels (for WebGL textures). */
export function pickWidth(entry: ImageEntry, cssWidth: number, pixelRatio = window.devicePixelRatio || 1): number {
  const target = cssWidth * Math.min(pixelRatio, 2);
  return entry.widths.find((w) => w >= target) ?? entry.widths[entry.widths.length - 1] ?? entry.width;
}

/** <picture> with AVIF and WebP sources and a blurred preview until it loads. */
export function createPicture(
  entry: ImageEntry,
  options: { sizes: string; alt: string; className?: string; eager?: boolean },
): HTMLPictureElement {
  const picture = document.createElement('picture');
  if (options.className) picture.className = options.className;

  for (const format of entry.formats) {
    if (format === 'webp') continue; // WebP goes on the <img> itself as the fallback.
    const source = document.createElement('source');
    source.type = `image/${format}`;
    source.srcset = imageSrcset(entry, format);
    source.sizes = options.sizes;
    picture.append(source);
  }

  const img = document.createElement('img');
  img.srcset = imageSrcset(entry, 'webp');
  img.sizes = options.sizes;
  img.src = imageUrl(entry, entry.widths[0] ?? entry.width);
  img.width = entry.width;
  img.height = entry.height;
  img.alt = options.alt;
  img.decoding = 'async';
  img.loading = options.eager ? 'eager' : 'lazy';
  if (options.eager) img.fetchPriority = 'high';
  img.style.backgroundImage = `url("${entry.lqip}")`;
  img.style.backgroundSize = 'cover';
  const onLoad = (): void => {
    img.style.removeProperty('background-image');
    if (img.currentSrc.endsWith('.avif')) takesAvif = true;
  };
  img.addEventListener('load', onLoad, { once: true });
  picture.append(img);

  return picture;
}

/**
 * Fills every `[data-image="ID"]` slot inside root with its <picture>
 * (`data-sizes`, `data-alt`, `data-eager` tune it), or a placeholder if there
 * is no such image. Returns the <img> elements that were added.
 */
export function mountImages(root: ParentNode = document, eager = false): HTMLImageElement[] {
  const added: HTMLImageElement[] = [];
  for (const slot of root.querySelectorAll<HTMLElement>('[data-image]:not([data-image-mounted])')) {
    slot.dataset.imageMounted = '';
    const id = slot.dataset.image ?? '';
    const entry = getImage(id);
    if (!entry) {
      const placeholder = document.createElement('div');
      placeholder.className = 'placeholder';
      placeholder.textContent = id;
      slot.append(placeholder);
      continue;
    }
    const picture = createPicture(entry, {
      sizes: slot.dataset.sizes ?? '100vw',
      alt: slot.dataset.alt ?? '',
      eager: eager || 'eager' in slot.dataset,
    });
    slot.append(picture);
    const img = picture.querySelector('img');
    if (img) added.push(img);
  }
  return added;
}

/** Resolves once the image has loaded (or failed), so a scene can start on real pixels. */
export function whenLoaded(img: HTMLImageElement): Promise<void> {
  if (img.complete && img.naturalWidth > 0) return img.decode().catch(() => undefined);
  return new Promise((resolve) => {
    const done = (): void => resolve(img.decode().catch(() => undefined));
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => resolve(), { once: true });
  });
}
