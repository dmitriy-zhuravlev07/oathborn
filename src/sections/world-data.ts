/**
 * Chapter IV, Aurelis: the six regions in the order the road takes them.
 * `map` is the place of the region on the map of Aurelis (M01), in percent of
 * its width and height. `edge` is the colour the torn edge burns with as the
 * region comes in (r, g, b).
 */
export type Weather = 'motes' | 'fireflies' | 'snow' | 'ash' | 'rain' | 'sparks';

export interface Region {
  name: string;
  text: string;
  tag: string;
  art: string;
  weather: Weather;
  map: [number, number];
  edge: string;
}

export const REGIONS: Region[] = [
  {
    name: 'Sunspire',
    text: 'The royal capital, built on cliffs above the great river. Its throne has stood empty since the death of the High King.',
    tag: 'House Solaris',
    art: 'E01',
    weather: 'motes',
    edge: '255, 196, 120',
    map: [46, 35],
  },
  {
    name: 'Sylvaren',
    text: 'An ancient elven forest. Its trees are older than the Crown, and the ruins beneath them still hold the old magic.',
    tag: 'House Thorne',
    art: 'E02',
    weather: 'fireflies',
    edge: '170, 255, 200',
    map: [16, 33],
  },
  {
    name: 'Northmark',
    text: 'A land of long winters and northern lights, held by the wolf clans from their timber fortresses.',
    tag: 'House Varg',
    art: 'E03',
    weather: 'snow',
    edge: '170, 215, 255',
    map: [48, 15],
  },
  {
    name: 'Ashen Wastes',
    text: 'Volcanic highlands where the dwarves have carved their forges deep into the black rock.',
    tag: 'House Anvilgard',
    art: 'E04',
    weather: 'ash',
    edge: '255, 130, 60',
    map: [74, 37],
  },
  {
    name: 'Duskmoor',
    text: 'Rain-soaked marshland and old knights’ castles, claimed by several Houses at once.',
    tag: 'Contested',
    art: 'E05',
    weather: 'rain',
    edge: '190, 205, 225',
    map: [22, 66],
  },
  {
    name: 'The Hollow',
    text: 'The realm beyond the Veil. Fragments of shattered land drift in the dark, and the Titans gather there.',
    tag: 'Beyond the Veil',
    art: 'E06',
    weather: 'sparks',
    edge: '200, 120, 255',
    map: [88, 50],
  },
];
