// 5 Difficulty Tiers mapped to vessels:
//   noob   -> Wooden Bucket
//   easy   -> Glass (DEFAULT!)
//   normal -> Brass Goblet
//   hard   -> Espresso Cup (tiny Italian demitasse smaller than an Apple!)
//   pro    -> Klein Bottle (non-orientable glass bottle with NO inside!)
export const DEFAULT_VESSEL_INDEX = 1; // 'easy' (Glass)

export const VESSELS = [
  {
    id: 'bucket',
    label: 'noob',
    vesselName: 'Wooden Bucket',
    modelUrl: './assets/vessels/wooden_bucket.glb',
    materialSound: 'wood',
    dropSpread: 0.46,
    dropY: 4.5,
    cavity: { floorY: 0.28, rimY: 2.02, rBottom: 0.74, rRim: 0.89 },
  },
  {
    id: 'glass',
    label: 'easy',
    vesselName: 'Glass',
    modelUrl: './assets/vessels/glass_cup.glb',
    materialSound: 'glass',
    isGlass: true,
    glassStyle: 'cup',
    dropSpread: 0.36,
    dropY: 4.5,
    cavity: { floorY: 0.26, rimY: 2.05, rBottom: 0.69, rRim: 0.83 },
  },
  {
    id: 'goblet',
    label: 'normal',
    vesselName: 'Brass Goblet',
    modelUrl: './assets/vessels/brass_goblet.glb',
    materialSound: 'brass',
    dropSpread: 0.24,
    dropY: 4.6,
    cavity: { floorY: 1.32, rimY: 2.35, rBottom: 0.34, rRim: 0.61 },
  },
  {
    id: 'espresso',
    label: 'hard',
    vesselName: 'Espresso Cup',
    modelUrl: './assets/vessels/espresso_cup.glb?v=2',
    materialSound: 'ceramic',
    dropSpread: 0.08,
    dropY: 3.15,
    cavity: null,
  },
  {
    id: 'klein',
    label: 'pro',
    vesselName: 'Klein Bottle',
    modelUrl: './assets/vessels/klein_bottle.glb?v=4',
    materialSound: 'glass',
    isGlass: true,
    glassStyle: 'klein',
    dropSpread: 0.38,
    dropY: 4.55,
    cavity: null,
  },
];
