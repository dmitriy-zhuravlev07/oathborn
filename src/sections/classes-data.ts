/**
 * The eight classes. Art: C01–C08; icons:
 * public/img/icons (emblem-<id>, role-<role>, skill-<id>-1..3).
 */
export type Role = 'tank' | 'melee' | 'ranged' | 'magic' | 'healer' | 'support';
export type Difficulty = 1 | 2 | 3;

export interface ClassInfo {
  id: string;
  name: string;
  art: string;
  /** Role icons and the label shown with them. */
  roles: (Role | 'pets')[];
  roleLabel: string;
  weapon: string;
  difficulty: Difficulty;
  text: string;
  skills: { name: string; text: string }[];
  /** Accent of the class (hex): the light behind the hero and the active emblem. */
  color: string;
}

export const DIFFICULTY = ['Low', 'Medium', 'High'] as const;

export const CLASSES: ClassInfo[] = [
  {
    id: 'knight',
    name: 'Knight',
    art: 'C01',
    roles: ['tank'],
    roleLabel: 'Tank',
    weapon: 'Greatsword, or sword and shield',
    difficulty: 1,
    text: 'The Knight is the party’s main defender. Clad in heavy plate, Knights draw enemies away from their allies and take the blows meant for them. In sieges, they hold the breach while the rest of the army moves up behind them.',
    skills: [
      { name: 'Oath of Iron', text: 'The party takes 30% less damage for 8 seconds.' },
      { name: 'Shield Wall', text: 'Blocks all attacks from the front while the shield is raised. The Knight cannot move during the block.' },
      { name: 'Sunfire Charge', text: 'A charge of up to 20 meters that leaves a trail of fire and knocks down the first enemy in its path.' },
    ],
    color: '#e9c47e',
  },
  {
    id: 'berserker',
    name: 'Berserker',
    art: 'C02',
    roles: ['melee'],
    roleLabel: 'Melee',
    weapon: 'Greataxe',
    difficulty: 2,
    text: 'Berserkers fight in the thick of battle and grow stronger as they are wounded. They give up defense for raw damage, so they rely on healers more than any other class and reward the ones who keep up with them.',
    skills: [
      { name: 'Bloodrage', text: 'Deals 5% more damage for every 10% of missing health.' },
      { name: 'Cleave the Pack', text: 'A wide swing that strikes all enemies in front and restores health based on damage dealt.' },
      { name: 'Howl of the North', text: 'Nearby enemies flee in fear for 3 seconds, and nearby allies gain movement speed.' },
    ],
    color: '#e0694a',
  },
  {
    id: 'assassin',
    name: 'Assassin',
    art: 'C03',
    roles: ['melee'],
    roleLabel: 'Melee',
    weapon: 'Twin daggers',
    difficulty: 3,
    text: 'Assassins move unseen, strike a single target from behind and withdraw before the enemy can respond. Their armor is light and their health is low, so they depend on timing and choosing the right moment to attack.',
    skills: [
      { name: 'Shadowstep', text: 'Teleports behind a target up to 15 meters away.' },
      { name: 'Twin Fangs', text: 'Two quick strikes. The second is always critical against targets below half health.' },
      { name: 'Veil of Smoke', text: 'Creates a cloud of smoke and grants invisibility for 4 seconds or until the next attack.' },
    ],
    color: '#9cc3d0',
  },
  {
    id: 'ranger',
    name: 'Ranger',
    art: 'C04',
    roles: ['ranged'],
    roleLabel: 'Ranged',
    weapon: 'Longbow, traps and a hawk',
    difficulty: 2,
    text: 'Rangers fight at long range, accompanied by a trained hawk that marks targets for the whole party. Their traps slow and hold enemies who try to close the distance.',
    skills: [
      { name: 'Piercing Volley', text: 'Fires five arrows in a line. Each arrow passes through its first target.' },
      { name: 'Hawk’s Mark', text: 'The hawk marks an enemy, and the party deals 10% more damage to it.' },
      { name: 'Thornsnare', text: 'A trap of thorns that roots the first enemy to trigger it for 4 seconds.' },
    ],
    color: '#94c98a',
  },
  {
    id: 'arcanist',
    name: 'Arcanist',
    art: 'C05',
    roles: ['magic'],
    roleLabel: 'Magic',
    weapon: 'Crystal staff',
    difficulty: 3,
    text: 'Arcanists command the elements of frost, fire and lightning. They deal the highest area damage of any class, but their armor is light and their strongest spells take time to cast. In large battles, a well-placed Arcanist can break an enemy formation.',
    skills: [
      { name: 'Frost Lance', text: 'A spear of ice that freezes a single target in place for 2 seconds.' },
      { name: 'Meteor Fall', text: 'After a 3-second cast, a meteor strikes the target area and leaves the ground burning.' },
      { name: 'Chain Lightning', text: 'Lightning that jumps between up to six enemies, weakening with each jump.' },
    ],
    color: '#8fb8f0',
  },
  {
    id: 'summoner',
    name: 'Summoner',
    art: 'C06',
    roles: ['magic', 'pets'],
    roleLabel: 'Magic · Pets',
    weapon: 'Rune tome and stone rod',
    difficulty: 2,
    text: 'Summoners are bound by ancient pacts to the spirits of stone and flame. They stay behind the front line while a rune golem holds it for them and a swarm of fire spirits attacks the enemy from all sides.',
    skills: [
      { name: 'Rune Golem', text: 'Summons a stone golem that draws enemy attacks and fights until destroyed.' },
      { name: 'Spirit Swarm', text: 'Releases a dozen fire spirits that seek out the nearest enemies.' },
      { name: 'Bound by Stone', text: 'The Summoner and the golem switch places and share its armor for 6 seconds.' },
    ],
    color: '#eda45a',
  },
  {
    id: 'oracle',
    name: 'Oracle',
    art: 'C07',
    roles: ['healer'],
    roleLabel: 'Healer',
    weapon: 'Sun staff',
    difficulty: 2,
    text: 'Oracles draw on the light of the old Crown and can see the threads of fate. They keep their allies alive through long battles, and when an ally falls, an Oracle can bring them back.',
    skills: [
      { name: 'Mending Light', text: 'A beam of light that heals the target and all allies next to it.' },
      { name: 'Fate’s Ward', text: 'The next blow that would kill the ally leaves them with 1 health instead.' },
      { name: 'Rekindle', text: 'Returns a fallen ally to battle with half their health. Once per fight.' },
    ],
    color: '#f1e3b0',
  },
  {
    id: 'bard',
    name: 'Bard',
    art: 'C08',
    roles: ['support'],
    roleLabel: 'Support',
    weapon: 'Lute-blade or war horn',
    difficulty: 1,
    text: 'Bards lead armies with music. Their hymns strengthen allies across a wide area, while their dirges weaken the enemy’s resolve. In sieges and raids, a Bard’s songs can decide the outcome of a battle.',
    skills: [
      { name: 'Battle Hymn', text: 'Allies within 30 meters deal more damage while the song plays.' },
      { name: 'Song of Haste', text: 'Nearby allies move and attack 15% faster.' },
      { name: 'Dirge of Despair', text: 'Enemies within hearing range deal less damage and receive less healing.' },
    ],
    color: '#e38aa0',
  },
];
