// Plan du jardin : lire tout ce qu'il faut pour le dessiner, et enregistrer les formes.
// Les colonnes `shape` et les dimensions du plan existent depuis l'étape 3
// (01_tables.sql) : aucune modification de la base n'est nécessaire.
import { supabase } from './supabase';
import { toAbsolute, type Shape, type Point } from '#lib/plan-geometry.ts';
import type { Exposure } from './zones.ts';
import type { LocationKind } from './locations.ts';
import type { PlantingStatus } from './plantings.ts';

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
	shape: Shape | null;
};

export type PlanPlanting = {
	id: string;
	location_id: string;
	status: PlantingStatus; // seulement 'planned' ou 'active' ici
	label: string; // ex. « Tomate Cœur de bœuf »
	shape: Shape | null; // relative à l'emplacement ; null = tout l'emplacement
};

// Tout ce que la page du plan affiche
export type GardenPlanData = {
	width: number | null; // largeur du cadre en mètres (null = pas encore saisie)
	length: number | null; // longueur en mètres
	outline: Point[] | null; // contour du jardin ; null = tout le cadre (07_contour.sql)
	zones: PlanZone[];
	locations: PlanLocation[];
	plantings: PlanPlanting[];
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
			.select('plan_width_m, plan_length_m, plan_outline')
			.eq('id', gardenId)
			.single(),
		supabase.from('zones').select('id, name, exposure, shape').eq('garden_id', gardenId).order('name'),
		supabase
			.from('locations')
			.select('id, name, kind, zone_id, is_mobile, width_cm, length_cm, shape')
			.eq('garden_id', gardenId)
			.order('name'),
		supabase
			.from('plantings')
			.select('id, location_id, status, shape, variety:varieties(name, species:species(name))')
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
		zones: zones.data,
		locations: locations.data,
		// On ne garde que les champs utiles, avec le nom déjà composé
		plantings: plantings.data.map((row: any) => ({
			id: row.id,
			location_id: row.location_id,
			status: row.status,
			label: plantingLabel(row),
			shape: row.shape
		}))
	};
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

// La forme d'une plantation sur le plan, en position absolue :
// sa propre forme si elle en a une, sinon tout son emplacement.
// null si son emplacement n'est pas (ou plus) sur le plan.
export function plantingShapeOnPlan(planting: PlanPlanting, locations: PlanLocation[]): Shape | null {
	const location = locations.find((location) => location.id === planting.location_id);
	if (!location?.shape) return null;
	return planting.shape ? toAbsolute(planting.shape, location.shape) : location.shape;
}
