/**
 * Chapter VI, the four ancient Houses.
 * `cloth` is the banner's fabric (top and bottom of its gradient); `color`
 * the light of the House, the accent of the chapter while it is chosen.
 */
export interface House {
  id: string;
  name: string;
  motto: string;
  region: string;
  text: string;
  crest: string;
  cloth: [string, string];
  color: string;
}

export const HOUSES: House[] = [
  {
    id: 'solaris',
    name: 'House Solaris',
    motto: 'Light endures.',
    region: 'Sunspire',
    text: 'Descendants of the royal line who hold Sunspire and its lands. They claim the empty throne by right of blood.',
    crest: 'H01',
    cloth: ['#6e4c1a', '#2e1d08'],
    color: '#f2c46e',
  },
  {
    id: 'varg',
    name: 'House Varg',
    motto: 'One pack, one winter.',
    region: 'Northmark',
    text: 'The wolf clans of Northmark, united under a single banner for the first time in a century.',
    crest: 'H02',
    cloth: ['#2b3d55', '#111a27'],
    color: '#9cc6ee',
  },
  {
    id: 'thorne',
    name: 'House Thorne',
    motto: 'We remember.',
    region: 'Sylvaren',
    text: 'Elven lords of Sylvaren and keepers of the oldest records in Aurelis. They have outlived three royal dynasties.',
    crest: 'H03',
    cloth: ['#21452e', '#0c2015'],
    color: '#8fdaa6',
  },
  {
    id: 'anvilgard',
    name: 'House Anvilgard',
    motto: 'Forged to last.',
    region: 'Ashen Wastes',
    text: 'Dwarven forge-masters of the Ashen Wastes. Their halls supply arms and armor to half the continent.',
    crest: 'H04',
    cloth: ['#5c2416', '#260c07'],
    color: '#ff9b62',
  },
];
