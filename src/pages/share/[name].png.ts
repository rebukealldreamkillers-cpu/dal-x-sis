// Weekly images (not linked from the site): /share/state-map.png, /share/state-map-square.png, /share/weekly.png, /share/weekly-square.png
// Linked as the og:image of /cyber-incident-map: /share/cyber-incident-map.png; square for posts: /share/cyber-incident-map-square.png
import type { APIRoute } from 'astro';
import { renderPng, pngResponse, stateMapSvg, weeklySvg, incidentMapSvg } from '../../lib/shareImages';

const IMAGES: Record<string, () => string> = {
  'state-map': () => stateMapSvg(false),
  'state-map-square': () => stateMapSvg(true),
  weekly: () => weeklySvg(false),
  'weekly-square': () => weeklySvg(true),
  'cyber-incident-map': () => incidentMapSvg(false),
  'cyber-incident-map-square': () => incidentMapSvg(true),
};

export function getStaticPaths() {
  return Object.keys(IMAGES).map((name) => ({ params: { name } }));
}

export const GET: APIRoute = ({ params }) => pngResponse(renderPng(IMAGES[params.name!]()));
