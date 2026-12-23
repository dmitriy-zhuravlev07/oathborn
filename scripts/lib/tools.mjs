/**
 * The programs the asset scripts run. Each is looked for in its environment
 * variable first, then in its usual places.
 */
import fs from 'node:fs';
import path from 'node:path';

const LOCAL = path.resolve(import.meta.dirname, '../../tools/ffmpeg');

/** FFMPEG_PATH, tools/ffmpeg in the project, or the one on the system's PATH. */
const ffmpegTool = (name, variable) => {
  const local = path.join(LOCAL, `${name}.exe`);
  return process.env[variable] ?? (fs.existsSync(local) ? local : name);
};

export const FFMPEG = ffmpegTool('ffmpeg', 'FFMPEG_PATH');
export const FFPROBE = ffmpegTool('ffprobe', 'FFPROBE_PATH');

/** CHROME_PATH or an installed Chrome (or Edge). */
export function findChrome() {
  const found = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((file) => file && fs.existsSync(file));
  if (!found) throw new Error('Chrome not found: set CHROME_PATH');
  return found;
}
