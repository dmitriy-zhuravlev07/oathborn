/**
 * Textures and shaders for the layers, made ready without holding the page up.
 *
 * A picture is fetched and decoded off the main thread (createImageBitmap),
 * then uploaded in its own turn. It is flipped and premultiplied while it is
 * decoded, and its colours are left alone: without premultiplied alpha the
 * cut-outs get a coloured fringe. WebGL ignores the texture's own flags for
 * bitmaps, so they are off.
 */
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Texture, TextureLoader, type Camera, type Scene, type WebGLRenderer } from 'three';
import { gpuTurn } from '../core/prepare.ts';

interface TextureOptions {
  /** For pictures drawn smaller than they are. */
  mipmaps?: boolean;
}

/** What was loaded, to load it again if the browser takes the context away. */
const loaded = new Map<Texture, string>();

async function decode(url: string): Promise<ImageBitmap> {
  const response = await fetch(url, { priority: 'low' });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
}

export async function loadTexture(renderer: WebGLRenderer, url: string, { mipmaps = true }: TextureOptions = {}): Promise<Texture> {
  let texture: Texture;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decode(url);
    texture = new Texture(bitmap);
    texture.flipY = false;
    texture.premultiplyAlpha = false;
  } catch {
    // No bitmaps from this format here: the usual way, on the main thread.
    texture = await new TextureLoader().loadAsync(url);
    texture.premultiplyAlpha = true;
  }
  texture.colorSpace = NoColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  texture.generateMipmaps = mipmaps;
  if (mipmaps) texture.anisotropy = 4;
  texture.needsUpdate = true;

  await gpuTurn();
  renderer.initTexture(texture);
  if (bitmap) {
    // It lives on the GPU now; the decoded copy would only hold memory.
    bitmap.close();
    texture.source.data = null;
    loaded.set(texture, url);
    texture.addEventListener('dispose', () => loaded.delete(texture));
  }
  return texture;
}

/** After a lost context: every picture is uploaded again. */
export function restoreTextures(): void {
  for (const [texture, url] of loaded) {
    void decode(url).then((bitmap) => {
      texture.source.data = bitmap;
      texture.needsUpdate = true;
    });
  }
}

/** Compiles a layer's shaders in the background, before its first frame. */
export async function warmShaders(renderer: WebGLRenderer, scene: Scene, camera: Camera): Promise<void> {
  await gpuTurn();
  await renderer.compileAsync(scene, camera);
}
