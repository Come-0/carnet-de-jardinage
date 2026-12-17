// L'historique : le journal, les récoltes, le début et la fin des plantations,
// mélangés dans une seule liste par date, la plus récente en premier.
// C'est le « cahier de manip » : la fiche d'une plantation montre le sien,
// la page Journal celui de tout le jardin.
import { supabase } from './supabase';
import type { JournalEntry } from './journal';
import type { Harvest } from './harvests';
import type { PlantingStatus } from './plantings';

// Ce qui est commun à tous les événements
type Base = {
	key: string; // un identifiant unique dans la liste (pour {#each … (key)})
	date: string; // 'AAAA-MM-JJ'
	plantingId: string;
	plantLabel: string; // « Tomate Cœur de bœuf », ou « Lavande »
};

// Un événement est l'un de ces quatre types. `kind` dit lequel : TypeScript
// sait alors quels champs existent (un « type union discriminé »). Par exemple,
// après `if (event.kind === 'harvest')`, event.harvest est forcément là.
export type HistoryEvent =
	| (Base & { kind: 'journal'; entry: JournalEntry })
	| (Base & { kind: 'harvest'; harvest: Harvest })
	| (Base & { kind: 'start'; planned: boolean })
	| (Base & { kind: 'end'; dead: boolean });

// Ce qu'il faut savoir d'une plantation pour ses événements de début et de fin
export type PlantingDates = {
	id: string;
	label: string;
	status: PlantingStatus;
	planted_on: string;
	ended_on: string | null;
};

// À date égale, l'ordre d'affichage (le plus récent en haut) :
// la fin, puis les notes et récoltes, puis le début
const rank = { end: 3, journal: 2, harvest: 2, start: 1 };

// Mélange tout en une seule liste triée.
// `sort` garde l'ordre d'origine entre deux éléments jugés égaux : les notes
// d'un même jour restent dans l'ordre où la base les a données.
export function mergeHistory(
	journal: { entry: JournalEntry; plantingId: string; plantLabel: string }[],
	harvests: { harvest: Harvest; plantingId: string; plantLabel: string }[],
	plantings: PlantingDates[]
): HistoryEvent[] {
	const events: HistoryEvent[] = [];
	for (const { entry, plantingId, plantLabel } of journal) {
		events.push({ kind: 'journal', key: `j-${entry.id}`, date: entry.entry_on, plantingId, plantLabel, entry });
	}
	for (const { harvest, plantingId, plantLabel } of harvests) {
		events.push({ kind: 'harvest', key: `h-${harvest.id}`, date: harvest.harvested_on, plantingId, plantLabel, harvest });
	}
	for (const p of plantings) {
		const common = { plantingId: p.id, plantLabel: p.label };
		events.push({ kind: 'start', key: `s-${p.id}`, date: p.planted_on, planned: p.status === 'planned', ...common });
		if (p.ended_on && (p.status === 'finished' || p.status === 'dead')) {
			events.push({ kind: 'end', key: `e-${p.id}`, date: p.ended_on, dead: p.status === 'dead', ...common });
		}
	}
	// Dates 'AAAA-MM-JJ' : la comparaison de textes suit l'ordre chronologique.
	// Renvoyer un nombre négatif place a avant b.
	return events.sort((a, b) => b.date.localeCompare(a.date) || rank[b.kind] - rank[a.kind]);
}

// Le nom d'une plante, à partir de sa variété jointe par Supabase
export function plantName(variety: { name: string; species: { name: string } }): string {
	return variety.name === 'Commune' ? variety.species.name : `${variety.species.name} ${variety.name}`;
}

// La partie jointe à chaque note ou récolte : sa plantation et le nom de la plante.
// `plantings!inner(…)` : une jointure « interne », qui permet de FILTRER sur une
// colonne de la plantation (.eq('planting.garden_id', …)) : on ne garde que les
// notes des plantations de ce jardin.
const PLANTING_JOIN = 'planting:plantings!inner(id, garden_id, variety:varieties(name, species(name)))';

// Tout l'historique d'un jardin (300 notes et 300 récoltes au plus, les plus récentes)
export async function listGardenHistory(gardenId: string): Promise<HistoryEvent[]> {
	const journalQuery = supabase
		.from('journal_entries')
		.select(`id, entry_on, kind, body, photo_path, ${PLANTING_JOIN}`)
		.eq('planting.garden_id', gardenId)
		.order('entry_on', { ascending: false })
		.order('created_at', { ascending: false })
		.limit(300);
	const harvestQuery = supabase
		.from('harvests')
		.select(`id, harvested_on, quantity, unit, quality, note, ${PLANTING_JOIN}`)
		.eq('planting.garden_id', gardenId)
		.order('harvested_on', { ascending: false })
		.limit(300);
	const plantingQuery = supabase
		.from('plantings')
		.select('id, status, planted_on, ended_on, variety:varieties(name, species(name))')
		.eq('garden_id', gardenId);

	// Promise.all lance les trois lectures EN MÊME TEMPS et attend qu'elles
	// soient toutes finies : plus rapide que trois `await` l'un après l'autre
	const [journal, harvests, plantings] = await Promise.all([journalQuery, harvestQuery, plantingQuery]);
	for (const result of [journal, harvests, plantings]) {
		if (result.error) throw new Error(result.error.message);
	}

	// `row: any` : Supabase ne sait pas que planting et variety sont des objets uniques
	return mergeHistory(
		(journal.data ?? []).map((row: any) => ({
			entry: { id: row.id, entry_on: row.entry_on, kind: row.kind, body: row.body, photo_path: row.photo_path },
			plantingId: row.planting.id,
			plantLabel: plantName(row.planting.variety)
		})),
		(harvests.data ?? []).map((row: any) => ({
			harvest: {
				id: row.id,
				harvested_on: row.harvested_on,
				quantity: row.quantity,
				unit: row.unit,
				quality: row.quality,
				note: row.note
			},
			plantingId: row.planting.id,
			plantLabel: plantName(row.planting.variety)
		})),
		(plantings.data ?? []).map((row: any) => ({
			id: row.id,
			label: plantName(row.variety),
			status: row.status,
			planted_on: row.planted_on,
			ended_on: row.ended_on
		}))
	);
}
