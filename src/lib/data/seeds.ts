// Graines : ce que j'ai en stock, quand et comment les semer.
// Comme le catalogue, les graines appartiennent à mon compte (09_catalogue_graines.sql).
import { supabase } from './supabase';
import { varietyLabel } from './catalog.ts';

// Où semer
export type SowMethod = 'direct' | 'pots' | 'indoor';
export const sowMethodLabels: Record<SowMethod, string> = {
	direct: 'En place, en pleine terre',
	pots: 'En godets ou en terrine',
	indoor: 'Sous abri, au chaud'
};

// Les mois, de 1 (janvier) à 12 (décembre) : monthNames[1] = 'janvier'
export const monthNames = [
	'',
	'janvier',
	'février',
	'mars',
	'avril',
	'mai',
	'juin',
	'juillet',
	'août',
	'septembre',
	'octobre',
	'novembre',
	'décembre'
];

export type Seed = {
	id: string;
	variety_id: string;
	variety_name: string; // joints depuis le catalogue
	species_name: string;
	quantity: string | null; // « 1 sachet », « une poignée »…
	source: string | null; // « Kokopelli », « récoltées au jardin »…
	acquired_on: string | null;
	best_before: string | null; // à semer avant (souvent écrit sur le sachet)
	sow_from: number | null; // mois de début de semis
	sow_to: number | null; // mois de fin
	sow_method: SowMethod | null;
	notes: string | null;
	used_up: boolean; // sachet épuisé
};

// Ce qu'on fournit pour ajouter ou modifier des graines
export type SeedFields = Omit<Seed, 'id' | 'variety_name' | 'species_name' | 'used_up'>;

const COLUMNS =
	'id, variety_id, quantity, source, acquired_on, best_before, sow_from, sow_to, sow_method, notes, used_up, variety:varieties(name, species(name))';

// Une ligne brute de Supabase → une Seed « à plat » (voir toVariety dans catalog.ts)
function toSeed(row: any): Seed {
	return {
		id: row.id,
		variety_id: row.variety_id,
		variety_name: row.variety.name,
		species_name: row.variety.species.name,
		quantity: row.quantity,
		source: row.source,
		acquired_on: row.acquired_on,
		best_before: row.best_before,
		sow_from: row.sow_from,
		sow_to: row.sow_to,
		sow_method: row.sow_method,
		notes: row.notes,
		used_up: row.used_up
	};
}

// Mes graines, triées par espèce puis par variété
export async function listMySeeds(userId: string): Promise<Seed[]> {
	const { data, error } = await supabase.from('seeds').select(COLUMNS).eq('owner_id', userId);
	if (error) throw new Error(error.message);
	const seeds = data.map(toSeed);
	seeds.sort(
		(a, b) =>
			a.species_name.localeCompare(b.species_name, 'fr') || a.variety_name.localeCompare(b.variety_name, 'fr')
	);
	return seeds;
}

export async function getSeed(id: string): Promise<Seed> {
	const { data, error } = await supabase.from('seeds').select(COLUMNS).eq('id', id).single();
	if (error) throw new Error(error.message);
	return toSeed(data);
}

export async function createSeed(fields: SeedFields): Promise<void> {
	const { error } = await supabase.from('seeds').insert(fields);
	if (error) throw new Error(error.message);
}

export async function updateSeed(id: string, fields: SeedFields): Promise<void> {
	const { error } = await supabase.from('seeds').update(fields).eq('id', id);
	if (error) throw new Error(error.message);
}

// Marque un sachet comme épuisé (ou le remet en stock)
export async function setUsedUp(id: string, usedUp: boolean): Promise<void> {
	const { error } = await supabase.from('seeds').update({ used_up: usedUp }).eq('id', id);
	if (error) throw new Error(error.message);
}

// Est-ce le moment de semer ce mois-ci ? (month : 1 à 12)
// « De septembre à février » passe par le Nouvel An : le mois est alors soit
// après septembre, soit avant février.
export function isSowingTime(seed: Seed, month: number): boolean {
	if (!seed.sow_from) return false;
	const to = seed.sow_to ?? seed.sow_from;
	return seed.sow_from <= to
		? month >= seed.sow_from && month <= to
		: month >= seed.sow_from || month <= to;
}

// La période de semis en clair : « de mars à mai », « en mars », ou ''
export function sowingText(seed: Seed): string {
	if (!seed.sow_from) return '';
	if (!seed.sow_to || seed.sow_to === seed.sow_from) return `en ${monthNames[seed.sow_from]}`;
	return `de ${monthNames[seed.sow_from]} à ${monthNames[seed.sow_to]}`;
}

// Le nom à afficher : « Tomate · Cœur de bœuf », ou « Lavande » (variété « Commune »)
export function seedLabel(seed: Seed): string {
	return varietyLabel({ name: seed.variety_name, species_name: seed.species_name });
}

// Supprime des graines (pour garder une trace, « Sachet épuisé » suffit)
export async function deleteSeed(id: string): Promise<void> {
	const { error } = await supabase.from('seeds').delete().eq('id', id);
	if (error) throw new Error(error.message);
}
