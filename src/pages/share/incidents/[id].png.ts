// One post image per reviewed incident: /share/incidents/<id>.png (1200 × 675).
import type { APIRoute } from 'astro';
import reviewed from '../../../data/reviewedIncidents.json';
import { renderPng, pngResponse, incidentSvg } from '../../../lib/shareImages';

export function getStaticPaths() {
  return reviewed.map((c) => ({ params: { id: c.id }, props: { c } }));
}

export const GET: APIRoute = ({ props }) => pngResponse(renderPng(incidentSvg(props.c)));
