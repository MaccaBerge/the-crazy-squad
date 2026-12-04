// The levels, in route order (game flow blueprint §3). Adding a level = a Tiled map plus one entry here.
export type LevelDef = {
  id: string;
  map: string; // map key: public/assets/maps/<map>.tmj
  name: string;
  music?: string; // a track in src/audio/sounds/, looping while the level plays
};

// shortcut: two test maps until the first real level exists.
export const LEVELS: LevelDef[] = [
  { id: 'test', map: 'test', name: 'Test Yard' },
  { id: 'backyard', map: 'backyard', name: 'The Backyard' },
];

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);
