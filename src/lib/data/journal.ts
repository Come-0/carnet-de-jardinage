// Journal d'une plantation : ce qui se passe au fil de la saison.
import { supabase } from './supabase';

export type JournalKind =
	| 'note'
	| 'watering'
	| 'feeding'
	| 'treatment'
	| 'pest_disease'
	| 'pruning'
	| 'transplant'
	| 'other';

export const journalKindLabels: Record<JournalKind, string> = {
	note: 'Note',
	watering: 'Arrosage',
	feeding: 'Apport (compost, engrais)',
	treatment: 'Traitement',
	pest_disease: 'Maladie ou ravageur',
	pruning: 'Taille',
	transplant: 'Repiquage',
	other: 'Autre'
};

export type JournalEntry = {
	id: string;
	entry_on: string; // date de l'entrée
	kind: JournalKind;
	body: string | null; // le texte libre
	photo_path: string | null; // chemin de la photo dans le stockage, ou null
};

export type NewJournalEntry = {
	entry_on: string;
	kind: JournalKind;
	body: string | null;
	photo_path: string | null;
};

const COLUMNS = 'id, entry_on, kind, body, photo_path';

// Les entrées d'une plantation, la plus récente en premier
export async function listJournal(plantingId: string): Promise<JournalEntry[]> {
	const { data, error } = await supabase
		.from('journal_entries')
		.select(COLUMNS)
		.eq('planting_id', plantingId)
		.order('entry_on', { ascending: false }) // du plus récent au plus ancien
		.order('created_at', { ascending: false }); // à date égale, la dernière écrite d'abord
	if (error) throw new Error(error.message);
	return data;
}

export async function addJournalEntry(plantingId: string, fields: NewJournalEntry): Promise<void> {
	const { error } = await supabase
		.from('journal_entries')
		.insert({ planting_id: plantingId, ...fields });
	if (error) throw new Error(error.message);
}
