/**
 * Chapter VII, Features: the six features of the game, the picture that
 * goes with each and the weather drawn over it.
 */
import type { Weather } from './world-data.ts';

export interface Feature {
  id: string;
  name: string;
  text: string;
  /** Picture ID. */
  image: string;
  weather: Weather;
}

export const FEATURES: Feature[] = [
  {
    id: 'world',
    name: 'One open world',
    text: 'Six regions on a single map, with no loading screens between them. A full day and night pass every two hours, and the weather changes the land: rivers freeze in Northmark, and the marsh roads of Duskmoor flood in the rain.',
    image: 'E11',
    weather: 'motes',
  },
  {
    id: 'wars',
    name: 'House wars',
    text: 'Houses set taxes on the lands they hold and make alliances with one another. Weekly sieges of 100 against 100 decide which castles they control.',
    image: 'S08',
    weather: 'rain',
  },
  {
    id: 'titans',
    name: 'Titans',
    text: 'World bosses the size of a fortress. A Titan that breaks through a rift marches toward the nearest city, and players across the server gather to stop it.',
    image: 'S01',
    weather: 'ash',
  },
  {
    id: 'blight',
    name: 'The Blight',
    text: 'The Hollow reclaims any zone that is left undefended. As the Blight spreads, towns and quests change with it, and players can drive it back.',
    image: 'S03',
    weather: 'sparks',
  },
  {
    id: 'raids',
    name: 'Dungeons and raids',
    text: 'Dungeons for parties of five open inside the rifts. Raids for twenty players lead through the Veil into the Hollow itself.',
    image: 'S04',
    weather: 'sparks',
  },
  {
    id: 'mounts',
    name: 'Mounts',
    text: 'Horses, northern wolves, lizards of the Ashen Wastes and griffins. Some parts of the map can only be reached by air.',
    image: 'S05',
    weather: 'motes',
  },
];
