// The levels, in route order (game flow blueprint §3). Adding a level = a Tiled map plus one entry here.
export type LevelDef = {
  id: string;
  map: string; // map key: public/assets/maps/<map>.tmj
  name: string;
  music?: string; // a track in src/audio/sounds/, looping while the level plays
};

// shortcut: only the test yard until the first real level exists (backyard.tmj is a map, not a level yet).
export const LEVELS: LevelDef[] = [{ id: 'test', map: 'test', name: 'Test Yard' }];

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);
