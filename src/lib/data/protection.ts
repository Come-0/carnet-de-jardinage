// Protéger une plante du froid : voile d'hivernage, pot rentré à l'abri, paillage…
// Tant qu'elle est protégée, les alertes de gel ne la signalent plus (dans l'appli
// et dans la notification du matin). Voir supabase/17_protection_froid.sql.
// Chaque protection posée ou retirée est notée au journal de la plante.
import { supabase } from './supabase';
import { addJournalEntry } from './journal.ts';
import { formatDate } from '../format.ts';

export const protectionChoices = ["Voile d'hivernage", "Rentrée à l'abri", 'Paillage', 'Cloche ou tunnel'];

export type Protection = { protection: string | null; protected_until: string | null };

// La fin de la saison des gelées : le 15 mai qui vient (après les « saints de glace »)
export function endOfFrostSeason(day: string): string {
	const year = Number(day.slice(0, 4));
	const thisYear = `${year}-05-15`;
	return day <= thisYear ? thisYear : `${year + 1}-05-15`;
}

// La protection d'une plantation (null si la colonne n'existe pas encore)
export async function getProtection(plantingId: string): Promise<Protection | null> {
	const { data, error } = await supabase
		.from('plantings')
		.select('protection, protected_until')
		.eq('id', plantingId)
		.single();
	return error ? null : data;
}

// Protège une ou plusieurs plantations jusqu'à une date
export async function protect(plantingIds: string[], protection: string, until: string, today: string): Promise<void> {
	const { error } = await supabase
		.from('plantings')
		.update({ protection, protected_until: until })
		.in('id', plantingIds);
	if (error) throw new Error(error.message);
	for (const id of plantingIds) {
		await addJournalEntry(id, {
			entry_on: today,
			kind: 'other',
			body: `Protégée du froid : ${protection.toLowerCase()} (jusqu'au ${formatDate(until)}).`,
			photo_path: null
		});
	}
}

// Retire la protection : les alertes de gel reprennent
export async function unprotect(plantingId: string, today: string): Promise<void> {
	const { error } = await supabase
		.from('plantings')
		.update({ protection: null, protected_until: null })
		.eq('id', plantingId);
	if (error) throw new Error(error.message);
	await addJournalEntry(plantingId, { entry_on: today, kind: 'other', body: 'Protection contre le froid retirée.', photo_path: null });
}
