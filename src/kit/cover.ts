/** The cover for link previews (cover.html, dev only). Marks <html> when the picture is ready to be taken. */
import { loadFonts } from '../core/fonts.ts';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/ui.css';
import '../styles/hero.css';
import { mountImages } from '../core/images.ts';
import { initUi } from '../ui/index.ts';

const images = mountImages(document, true);
initUi();
await Promise.all([loadFonts(), ...images.map((img) => img.decode())]);
document.documentElement.dataset.ready = '';
