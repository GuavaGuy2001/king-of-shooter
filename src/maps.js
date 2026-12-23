// Map registry: builds one of the ten locations and finalises spawns and navigation.

import { MAP_BY_ID } from './data.js';
import { WorldBuilder } from './world.js';
import { buildCity, buildFactory } from './locations/urban.js';
import { buildForest, buildBeach, buildDesert, buildPark } from './locations/nature.js';
import { buildHospital, buildCemetery } from './locations/spooky.js';
import { buildAiHall, buildExchange } from './locations/tech.js';

const BUILDERS = {
  city: buildCity,
  forest: buildForest,
  beach: buildBeach,
  factory: buildFactory,
  desert: buildDesert,
  park: buildPark,
  hospital: buildHospital,
  cemetery: buildCemetery,
  aihall: buildAiHall,
  exchange: buildExchange,
};

export function buildMap(mapId, opts = {}) {
  const def = MAP_BY_ID[mapId] || MAP_BY_ID.city;
  const builder = BUILDERS[def.id] || buildCity;
  const b = new WorldBuilder(def, opts);
  builder(b, def);
  b.finalize();
  return b;
}

export const MAP_IDS = Object.keys(BUILDERS);
