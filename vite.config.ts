import { defineConfig, type Plugin } from 'vite';
import manifestJson from './src/generated/images.json' with { type: 'json' };

/**
 * Where the site is published, with the slash at the end: 'https://example.com/'
 * or 'https://name.github.io/oathborn/'. Link previews need the full address of
 * the cover: until this is filled in, they may come without the picture.
 */
const SITE_URL: string = 'https://oathborn.dzlabs.workers.dev/';

const manifest = manifestJson as Record<string, { file: string; widths: number[]; formats: string[] }>;

/**
 * Pictures are mounted by script (src/core/images.ts), so the browser would
 * find the first screen's art only after the bundle has loaded and run. For
 * every `[data-image][data-eager]` slot in the page this writes a preload
 * link into <head> with the same AVIF srcset and sizes the script will use,
 * so the download starts while the HTML is still being read. The links stand
 * after the viewport tag: before it a phone still counts the page as 980px
 * wide and fetches a second, larger picture for nothing.
 */
function preloadEagerImages(): Plugin {
  let base = '/';
  return {
    name: 'preload-eager-images',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html) {
      const links: string[] = [];
      for (const slot of html.matchAll(/<[^>]*data-image="([^"]+)"[^>]*>/g)) {
        const tag = slot[0];
        if (!/\sdata-eager[\s>=]/.test(tag)) continue;
        const entry = manifest[slot[1] ?? ''];
        if (!entry) continue;
        const format = entry.formats.includes('avif') ? 'avif' : 'webp';
        const sizes = /data-sizes="([^"]+)"/.exec(tag)?.[1] ?? '100vw';
        const srcset = entry.widths.map((w) => `${base}img/${entry.file}-${w}.${format} ${w}w`).join(', ');
        links.push(`<link rel="preload" as="image" type="image/${format}" imagesrcset="${srcset}" imagesizes="${sizes}" fetchpriority="high">`);
      }
      return html.replace(/<meta name="viewport"[^>]*>/, (viewport) => [viewport, ...links].join('\n    '));
    },
  };
}

/** The faces of the first screen, by the start of their file names. */
const FIRST_FONTS = ['marcellus-latin-400', 'marcellus-sc-latin-400', 'eb-garamond-latin-wght-normal', 'eb-garamond-latin-wght-italic', 'noto-sans-runic-runic-400'];

/**
 * The browser finds a font only when the styles are in and some text asks for
 * it (the runes: not before the script has run). A preload link starts all of
 * them with the page. Build only: names are known once the bundle is.
 */
function preloadFonts(): Plugin {
  let base = '/';
  return {
    name: 'preload-fonts',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((file) => file.endsWith('.woff2') && FIRST_FONTS.some((name) => file.split('/').pop()?.startsWith(name)));
        return files.map((file) => ({
          tag: 'link',
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `${base}${file}`, crossorigin: '' },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

/** Full addresses for link previews and search engines, once SITE_URL is known. */
function siteAddress(): Plugin {
  return {
    name: 'site-address',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes('property="og:image"')) return html;
        if (!SITE_URL) {
          console.warn('\nSITE_URL is empty in vite.config.ts: link previews may come without the picture.');
          return html;
        }
        return {
          html: html.replace(/(property="og:image" content=")[^"]*/, `$1${new URL('og-cover.jpg', SITE_URL).href}`),
          tags: [
            { tag: 'link', attrs: { rel: 'canonical', href: SITE_URL }, injectTo: 'head' as const },
            { tag: 'meta', attrs: { property: 'og:url', content: SITE_URL }, injectTo: 'head' as const },
          ],
        };
      },
    },
  };
}

/**
 * Two builds into one folder (npm run build): the landing page, then the 404
 * page (--mode not-found). Together they would share chunks, and the landing
 * page would load in more pieces for the sake of a page few people see.
 */
export default defineConfig(({ mode }) => ({
  // Relative, so the built site works from any folder. The 404 page answers at
  // any address and finds the folder of the site by itself (404.html).
  base: './',
  plugins: [preloadEagerImages(), preloadFonts(), siteAddress()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    // Images live in public/img and are referenced by URL, never inlined.
    assetsInlineLimit: 0,
    // three.js alone is ~600 kB minified.
    chunkSizeWarningLimit: 1000,
    ...(mode === 'not-found' && { emptyOutDir: false, copyPublicDir: false, rolldownOptions: { input: '404.html' } }),
  },
}));
