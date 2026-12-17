// Récoltes d'une plantation.
import { supabase } from './supabase';

export type Harvest = {
	id: string;
	harvested_on: string;
	quantity: number | null;
	unit: string | null; // saisie libre : g, kg, pièces, bottes…
	quality: number | null; // de 1 à 5, facultative
	note: string | null;
};

export type NewHarvest = {
	harvested_on: string;
	quantity: number | null;
	unit: string | null;
	quality: number | null;
	note: string | null;
};

const COLUMNS = 'id, harvested_on, quantity, unit, quality, note';

// Les récoltes d'une plantation, la plus récente en premier
export async function listHarvests(plantingId: string): Promise<Harvest[]> {
	const { data, error } = await supabase
		.from('harvests')
		.select(COLUMNS)
		.eq('planting_id', plantingId)
		.order('harvested_on', { ascending: false });
	if (error) throw new Error(error.message);
	return data;
}

export async function addHarvest(plantingId: string, fields: NewHarvest): Promise<void> {
	const { error } = await supabase.from('harvests').insert({ planting_id: plantingId, ...fields });
	if (error) throw new Error(error.message);
}

// Additionne les quantités récoltées, unité par unité.
// Ex. [2 kg, 1,5 kg, 3 pièces] → [{ unit: 'kg', total: 3.5 }, { unit: 'pièces', total: 3 }]
// Les unités étant saisies librement, « kg » et « Kg » sont regroupées (minuscules).
// La fonction accepte n'importe quelle liste d'objets qui ont au moins `quantity` et `unit` :
// des Harvest complets (fiche plantation) comme des récoltes réduites (fiche variété).
export function totalsByUnit(
	harvests: { quantity: number | null; unit: string | null }[]
): { unit: string; total: number }[] {
	const totals: Record<string, number> = {}; // un dictionnaire : unité → total
	for (const harvest of harvests) {
		if (harvest.quantity === null) continue; // pas de quantité : on passe à la suivante
		const unit = (harvest.unit ?? '').trim().toLowerCase();
		totals[unit] = (totals[unit] ?? 0) + harvest.quantity;
	}
	// Object.entries transforme le dictionnaire en liste de paires [unité, total]
	return Object.entries(totals).map(([unit, total]) => ({ unit, total }));
}

// Supprime une récolte
export async function deleteHarvest(id: string): Promise<void> {
	const { error } = await supabase.from('harvests').delete().eq('id', id);
	if (error) throw new Error(error.message);
}
