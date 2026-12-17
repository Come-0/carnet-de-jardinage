// Plantations : une variété, dans un emplacement, à une date.
// C'est la « manip » du cahier de labo : conditions de départ, journal, récoltes, bilan.
import { supabase } from './supabase';
import type { Shape } from '#lib/plan-geometry.ts';
import type { Toxicity } from './catalog.ts';
import { photoPathsOf, removePhotos } from './photos.ts';
import type { LocationKind } from './locations';
import type { Exposure } from './zones';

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

// Une plantation, avec les noms de sa variété, de son espèce et de son emplacement
export type Planting = {
	id: string;
	garden_id: string;
	location_id: string;
	variety_id: string;
	status: PlantingStatus;
	planted_on: string; // date de plantation, ou date prévue
	origin: PlantingOrigin | null;
	plant_count: number | null; // nombre de pieds
	// Le bilan (vide tant que la plantation n'est pas clôturée)
	ended_on: string | null; // date de fin
	end_cause: string | null; // cause probable de fin
	rating: number | null; // note sur 5
	redo: boolean | null; // à refaire ? (null = pas encore décidé)
	review: string | null; // commentaire de bilan
	// Les noms joints depuis d'autres tables
	variety_name: string;
	variety_link: string | null; // page de conseils de la variété
	variety_toxicity: Toxicity | null; // pour afficher la zone de danger
	variety_toxicity_notes: string | null;
	species_name: string;
	location_name: string;
};

// Les conditions de départ qu'on peut corriger après coup
export type PlantingConditions = {
	location_id: string;
	variety_id: string;
	planted_on: string;
	origin: PlantingOrigin | null;
	plant_count: number | null;
};

// Ce qu'on fournit pour créer une plantation
export type NewPlanting = {
	location_id: string;
	variety_id: string;
	status: PlantingStatus;
	planted_on: string;
	origin: PlantingOrigin | null;
	plant_count: number | null;
	shape: Shape | null; // place sur le plan, relative à l'emplacement (null = tout l'emplacement)
};

// Le bilan qu'on écrit en clôturant une plantation
export type PlantingReview = {
	status: 'finished' | 'dead'; // une plantation clôturée est terminée ou morte
	ended_on: string;
	end_cause: string | null;
	rating: number | null;
	redo: boolean | null;
	review: string | null;
};

// Une plantation avec tout son contexte, pour la fiche variété.
// `Planting & { … }` veut dire : « tous les champs de Planting, plus ceux-ci ».
export type PlantingWithContext = Planting & {
	garden_name: string;
	location_kind: LocationKind;
	location_substrate: string | null;
	zone_name: string | null; // zone ACTUELLE de l'emplacement
	zone_exposure: Exposure | null;
	harvests: { quantity: number | null; unit: string | null }[];
};

// --- Les colonnes lues ---

// Les colonnes communes à toutes les lectures.
// `variety:varieties(name, species(name))` joint la variété, puis son espèce :
// le résultat contient { variety: { name: …, species: { name: … } } }.
const BASE_COLUMNS =
	'id, garden_id, location_id, variety_id, status, planted_on, origin, plant_count, ' +
	'ended_on, end_cause, rating, redo, review, variety:varieties(name, link, toxicity, toxicity_notes, species(name))';

// Lecture simple : on joint aussi le nom de l'emplacement
const COLUMNS = BASE_COLUMNS + ', location:locations(name)';

// Lecture avec tout le contexte : le jardin, l'emplacement et sa zone,
// et les récoltes (quantité et unité) pour calculer les totaux
const CONTEXT_COLUMNS =
	BASE_COLUMNS +
	', garden:gardens(name)' +
	', location:locations(name, kind, substrate, zone:zones(name, exposure))' +
	', harvests(quantity, unit)';

// Transforme une ligne renvoyée par Supabase en Planting « à plat ».
// `row: any` dit à TypeScript de ne pas vérifier cette ligne brute (il ne sait pas
// que variety et species sont des objets uniques) ; le type Planting renvoyé
// sert de contrat pour le reste de l'appli.
function toPlanting(row: any): Planting {
	return {
		id: row.id,
		garden_id: row.garden_id,
		location_id: row.location_id,
		variety_id: row.variety_id,
		status: row.status,
		planted_on: row.planted_on,
		origin: row.origin,
		plant_count: row.plant_count,
		ended_on: row.ended_on,
		end_cause: row.end_cause,
		rating: row.rating,
		redo: row.redo,
		review: row.review,
		variety_name: row.variety.name,
		variety_link: row.variety.link,
		variety_toxicity: row.variety.toxicity,
		variety_toxicity_notes: row.variety.toxicity_notes,
		species_name: row.variety.species.name,
		location_name: row.location.name
	};
}

// Pareil, avec le contexte en plus.
// `...toPlanting(row)` reprend tous les champs de Planting, puis on ajoute les autres.
// `row.location.zone?.name ?? null` : la zone peut manquer (emplacement sans zone).
function toPlantingWithContext(row: any): PlantingWithContext {
	return {
		...toPlanting(row),
		garden_name: row.garden.name,
		location_kind: row.location.kind,
		location_substrate: row.location.substrate,
		zone_name: row.location.zone?.name ?? null,
		zone_exposure: row.location.zone?.exposure ?? null,
		harvests: row.harvests
	};
}

// Traduit les erreurs de la base qu'on peut rencontrer en écrivant une plantation
function inFrench(error: { code: string; message: string }): string {
	if (error.code === '23514') return 'La date de fin ne peut pas être avant la date de plantation.';
	return error.message;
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

// Toutes les plantations d'une variété, dans tous les jardins auxquels j'ai accès,
// avec leur contexte et leurs récoltes. La plus récente en premier.
export async function listVarietyPlantings(varietyId: string): Promise<PlantingWithContext[]> {
	const { data, error } = await supabase
		.from('plantings')
		.select(CONTEXT_COLUMNS)
		.eq('variety_id', varietyId)
		.order('planted_on', { ascending: false });
	if (error) throw new Error(error.message);
	return data.map(toPlantingWithContext);
}

// Crée une plantation et renvoie son identifiant (pour ouvrir sa fiche ensuite)
export async function createPlanting(gardenId: string, fields: NewPlanting): Promise<string> {
	const { data, error } = await supabase
		.from('plantings')
		.insert({ garden_id: gardenId, ...fields })
		.select('id')
		.single();
	if (error) throw new Error(inFrench(error));
	return data.id;
}

// Une plantation prévue passe « en place », à la date indiquée.
// `.update({ … })` modifie les colonnes données, sur les lignes choisies par `.eq`.
export async function markAsPlanted(id: string, date: string): Promise<void> {
	const { error } = await supabase
		.from('plantings')
		.update({ status: 'active', planted_on: date })
		.eq('id', id);
	if (error) throw new Error(inFrench(error));
}

// Enregistre (ou corrige) le bilan d'une plantation
export async function saveReview(id: string, review: PlantingReview): Promise<void> {
	const { error } = await supabase.from('plantings').update(review).eq('id', id);
	if (error) throw new Error(inFrench(error));
}

// Corrige les conditions de départ d'une plantation.
// Si l'emplacement change, l'ancienne place sur le plan n'a plus de sens : on l'efface.
export async function updatePlantingConditions(
	id: string,
	fields: PlantingConditions,
	locationChanged: boolean
): Promise<void> {
	const changes = locationChanged ? { ...fields, shape: null } : fields;
	const { error } = await supabase.from('plantings').update(changes).eq('id', id);
	if (error) throw new Error(inFrench(error));
}

// Supprime une plantation. Son journal et ses récoltes partent avec elle (la base
// s'en charge : « on delete cascade ») ; on efface aussi les photos du stockage.
// On lit leurs chemins AVANT, puisque les entrées du journal vont disparaître.
export async function deletePlanting(id: string): Promise<void> {
	const paths = await photoPathsOf([id]);
	const { error } = await supabase.from('plantings').delete().eq('id', id);
	if (error) throw new Error(error.message);
	await removePhotos(paths);
}
