// Plantations : une variété, dans un emplacement, à une date.
// C'est la « manip » du cahier de labo : conditions de départ, journal, récoltes, bilan.
import { supabase } from './supabase';

// --- Les listes de choix et leurs textes en français ---

export type PlantingStatus = 'planned' | 'active' | 'finished' | 'dead';

export const statusLabels: Record<PlantingStatus, string> = {
	planned: 'Prévue',
	active: 'En place',
	finished: 'Terminée',
	dead: 'Morte'
};

export type PlantingOrigin =
	| 'home_sown'
	| 'direct_sown'
	| 'bought_plant'
	| 'cutting'
	| 'division'
	| 'bulb'
	| 'gift'
	| 'other';

export const originLabels: Record<PlantingOrigin, string> = {
	home_sown: 'Semis en godet',
	direct_sown: 'Semis en place',
	bought_plant: 'Plant acheté',
	cutting: 'Bouture',
	division: 'Division',
	bulb: 'Bulbe ou tubercule',
	gift: 'Don',
	other: 'Autre'
};

// --- Les types ---

// Une plantation, avec les noms de sa variété et de son espèce
export type Planting = {
	id: string;
	location_id: string;
	variety_id: string;
	status: PlantingStatus;
	planted_on: string; // date de plantation, ou date prévue
	origin: PlantingOrigin | null;
	plant_count: number | null; // nombre de pieds
	variety_name: string;
	species_name: string;
	location_name: string;
};

// Ce qu'on fournit pour créer une plantation
export type NewPlanting = {
	location_id: string;
	variety_id: string;
	status: PlantingStatus;
	planted_on: string;
	origin: PlantingOrigin | null;
	plant_count: number | null;
};

// Les colonnes lues pour une plantation.
// `variety:varieties(name, species(name))` joint la variété, puis son espèce :
// le résultat contient { variety: { name: …, species: { name: … } } }.
// `location:locations(name)` joint de même l'emplacement.
const COLUMNS =
	'id, location_id, variety_id, status, planted_on, origin, plant_count, ' +
	'variety:varieties(name, species(name)), location:locations(name)';

// Transforme une ligne renvoyée par Supabase en Planting « à plat ».
// `row: any` dit à TypeScript de ne pas vérifier cette ligne brute (il ne sait pas
// que variety et species sont des objets uniques) ; le type Planting renvoyé
// sert de contrat pour le reste de l'appli.
function toPlanting(row: any): Planting {
	return {
		id: row.id,
		location_id: row.location_id,
		variety_id: row.variety_id,
		status: row.status,
		planted_on: row.planted_on,
		origin: row.origin,
		plant_count: row.plant_count,
		variety_name: row.variety.name,
		species_name: row.variety.species.name,
		location_name: row.location.name
	};
}

// --- Les fonctions ---

// Les plantations « en cours » d'un jardin : prévues ou en place
export async function listCurrentPlantings(gardenId: string): Promise<Planting[]> {
	const { data, error } = await supabase
		.from('plantings')
		.select(COLUMNS)
		.eq('garden_id', gardenId)
		.in('status', ['planned', 'active']) // where status in ('planned', 'active')
		.order('planted_on');
	if (error) throw new Error(error.message);
	return data.map(toPlanting); // applique toPlanting à chaque ligne
}

// Une plantation précise, par son identifiant
export async function getPlanting(id: string): Promise<Planting> {
	const { data, error } = await supabase.from('plantings').select(COLUMNS).eq('id', id).single();
	if (error?.code === 'PGRST116') throw new Error('Plantation introuvable.');
	if (error) throw new Error(error.message);
	return toPlanting(data);
}

// Crée une plantation et renvoie son identifiant (pour ouvrir sa fiche ensuite)
export async function createPlanting(gardenId: string, fields: NewPlanting): Promise<string> {
	const { data, error } = await supabase
		.from('plantings')
		.insert({ garden_id: gardenId, ...fields })
		.select('id')
		.single();
	if (error) throw new Error(error.message);
	return data.id;
}
