// Plan du jardin : lire tout ce qu'il faut pour le dessiner, et enregistrer les formes.
// Les colonnes `shape` et les dimensions du plan existent depuis l'étape 3
// (01_tables.sql) : aucune modification de la base n'est nécessaire.
import { supabase } from './supabase';
import { toAbsolute, type Shape, type Point } from '#lib/plan-geometry.ts';
import type { Exposure } from './zones.ts';
import type { LocationKind } from './locations.ts';
import type { PlantingStatus } from './plantings.ts';
import type { Toxicity } from './catalog.ts';
import { photoUrls } from './photos.ts';

export type PlanZone = {
	id: string;
	name: string;
	exposure: Exposure | null;
	shape: Shape | null; // null = pas encore placée sur le plan
};

export type PlanLocation = {
	id: string;
	name: string;
	kind: LocationKind;
	zone_id: string | null;
	is_mobile: boolean;
	width_cm: number | null; // dimensions déclarées (08_ameliorations.sql), facultatives
	length_cm: number | null;
	is_round: boolean; // rond : diamètre dans width_cm (12_emplacements_ronds.sql)
	covers_garden: boolean; // la pleine terre de tout le jardin : pas de forme, c'est le terrain
	shape: Shape | null;
};

export type PlanPlanting = {
	id: string;
	location_id: string;
	status: PlantingStatus; // seulement 'planned' ou 'active' ici
	label: string; // le nom complet, ex. « Tomate Cœur de bœuf »
	species: string; // l'espèce seule, ex. « Tomate » : le nom court, de plus loin sur le plan
	toxicity: Toxicity | null; // celle de sa variété, pour avertir
	shape: Shape | null; // relative à l'emplacement ; null = tout l'emplacement
};

// Tout ce que la page du plan affiche
export type GardenPlanData = {
	width: number | null; // largeur du cadre en mètres (null = pas encore saisie)
	length: number | null; // longueur en mètres
	outline: Point[] | null; // contour du jardin ; null = tout le cadre (07_contour.sql)
	north: number | null; // direction du nord en degrés (0 = en haut) ; null = non indiquée (11_nord_du_plan.sql)
	zones: PlanZone[];
	locations: PlanLocation[];
	plantings: PlanPlanting[];
	photos: Record<string, string>; // la dernière photo de chaque plantation : id → adresse
};

// Le nom affiché d'une plantation : l'espèce, puis la variété sauf si c'est « Commune »
function plantingLabel(row: any): string {
	const variety = row.variety?.name ?? '';
	const species = row.variety?.species?.name ?? '';
	return variety && variety !== 'Commune' ? `${species} ${variety}` : species;
}

export async function loadPlan(gardenId: string): Promise<GardenPlanData> {
	// Promise.all lance les quatre lectures EN MÊME TEMPS et attend qu'elles soient
	// toutes finies : plus rapide que quatre `await` à la suite, surtout en 4G.
	// Le résultat est une liste de quatre réponses, dans l'ordre des demandes.
	const [garden, zones, locations, plantings] = await Promise.all([
		supabase
			.from('gardens')
			.select('plan_width_m, plan_length_m, plan_outline, plan_north')
			.eq('id', gardenId)
			.single(),
		supabase.from('zones').select('id, name, exposure, shape').eq('garden_id', gardenId).order('name'),
		supabase
			.from('locations')
			.select('id, name, kind, zone_id, is_mobile, width_cm, length_cm, is_round, covers_garden, shape')
			.eq('garden_id', gardenId)
			.order('name'),
		supabase
			.from('plantings')
			.select('id, location_id, status, shape, variety:varieties(name, toxicity, species:species(name))')
			.eq('garden_id', gardenId)
			.in('status', ['planned', 'active'])
	]);
	// Une erreur sur l'une des quatre lectures ? (une vérification par réponse :
	// après chacune, TypeScript sait que data n'est plus null)
	if (garden.error) throw new Error(garden.error.message);
	if (zones.error) throw new Error(zones.error.message);
	if (locations.error) throw new Error(locations.error.message);
	if (plantings.error) throw new Error(plantings.error.message);

	return {
		width: garden.data.plan_width_m,
		length: garden.data.plan_length_m,
		outline: garden.data.plan_outline,
		north: garden.data.plan_north ?? null,
		zones: zones.data,
		locations: locations.data,
		// On ne garde que les champs utiles, avec le nom déjà composé
		plantings: plantings.data.map((row: any) => ({
			id: row.id,
			location_id: row.location_id,
			status: row.status,
			label: plantingLabel(row),
			species: row.variety?.species?.name || plantingLabel(row),
			toxicity: row.variety?.toxicity ?? null,
			shape: row.shape
		})),
		photos: await latestPhotos(plantings.data.map((row) => row.id))
	};
}

// La dernière photo du journal de chaque plantation : { id de la plantation → adresse }.
// Les entrées sont lues de la plus récente à la plus ancienne : la première
// rencontrée pour une plantation est donc sa dernière photo.
async function latestPhotos(plantingIds: string[]): Promise<Record<string, string>> {
	if (plantingIds.length === 0) return {};
	const { data, error } = await supabase
		.from('journal_entries')
		.select('planting_id, photo_path')
		.in('planting_id', plantingIds)
		.not('photo_path', 'is', null)
		.order('entry_on', { ascending: false })
		.order('created_at', { ascending: false });
	if (error) return {}; // sans photos, le plan s'affiche quand même
	const pathOf: Record<string, string> = {};
	for (const row of data) {
		if (!pathOf[row.planting_id]) pathOf[row.planting_id] = row.photo_path;
	}
	// Les adresses signées, en une seule demande
	const urls = await photoUrls(Object.values(pathOf));
	const result: Record<string, string> = {};
	for (const [plantingId, path] of Object.entries(pathOf)) {
		if (urls[path]) result[plantingId] = urls[path];
	}
	return result;
}

// Enregistre les dimensions du jardin
export async function savePlanSize(gardenId: string, width: number, length: number): Promise<void> {
	const { error } = await supabase
		.from('gardens')
		.update({ plan_width_m: width, plan_length_m: length })
		.eq('id', gardenId);
	if (error) throw new Error(error.message);
}

// Enregistre le contour du jardin (null pour revenir au rectangle)
export async function savePlanOutline(gardenId: string, outline: Point[] | null): Promise<void> {
	const { error } = await supabase.from('gardens').update({ plan_outline: outline }).eq('id', gardenId);
	if (error) throw new Error(error.message);
}

// Enregistre la direction du nord sur le plan (null : ne plus l'afficher)
export async function savePlanNorth(gardenId: string, north: number | null): Promise<void> {
	const { error } = await supabase.from('gardens').update({ plan_north: north }).eq('id', gardenId);
	if (error) throw new Error(error.message);
}

// Ce qu'on peut placer sur le plan : le nom de la table et l'identifiant de la ligne
export type PlanItemKind = 'zones' | 'locations' | 'plantings';

// Enregistre la forme d'une zone, d'un emplacement ou d'une plantation
// (shape = null pour la retirer du plan)
export async function saveShape(kind: PlanItemKind, id: string, shape: Shape | null): Promise<void> {
	const { error } = await supabase.from(kind).update({ shape }).eq('id', id);
	if (error) throw new Error(error.message);
}

// --- Petites fonctions utiles au plan (sans accès à la base) ---

// Un élément du plan : dans quelle table, et quelle ligne.
// Le contour du jardin est un élément à part : { kind: 'outline', id: '' }.
export type PlanItem = { kind: PlanItemKind | 'outline'; id: string };

// Deux éléments sont-ils le même ? (`?.` : si a ou b vaut null, la réponse est false)
export function sameItem(a: PlanItem | null, b: PlanItem | null): boolean {
	return a?.kind === b?.kind && a?.id === b?.id;
}

// Un emplacement rentré à l'intérieur (sa zone est « Intérieur ») n'est pas sur le plan du jardin
export function isIndoor(location: PlanLocation, zones: PlanZone[]): boolean {
	const zone = zones.find((zone) => zone.id === location.zone_id);
	return zone?.exposure === 'indoor';
}

// Le repère du sol du jardin : ses plantations sont placées depuis le coin du jardin (0, 0)
export const GARDEN_ORIGIN: Shape = { type: 'rect', x: 0, y: 0, w: 0, h: 0 };

// La forme qui sert de repère aux plantations d'un emplacement : la sienne,
// ou le coin du jardin pour la pleine terre de tout le jardin (null : pas sur le plan)
export function referenceShape(location: PlanLocation): Shape | null {
	return location.covers_garden ? GARDEN_ORIGIN : location.shape;
}

// La pleine terre de tout le jardin, s'il y en a une
export function gardenGround(locations: PlanLocation[]): PlanLocation | undefined {
	return locations.find((location) => location.covers_garden);
}

// La forme d'une plantation sur le plan, en position absolue :
// sa propre forme si elle en a une, sinon tout son emplacement.
// null si son emplacement n'est pas (ou plus) sur le plan, ou si c'est le sol
// du jardin sans place précise (on ne colorie pas tout le jardin).
export function plantingShapeOnPlan(planting: PlanPlanting, locations: PlanLocation[]): Shape | null {
	const location = locations.find((location) => location.id === planting.location_id);
	if (!location) return null;
	const reference = referenceShape(location);
	if (!reference) return null;
	if (planting.shape) return toAbsolute(planting.shape, reference);
	return location.covers_garden ? null : location.shape;
}
