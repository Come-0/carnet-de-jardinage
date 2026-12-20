// Les tâches : « Engrais toutes les semaines à partir du 1er avril ».
// Une tâche concerne une plantation, ou tout le jardin (planting_id null).
// Voir supabase/13_taches_meteo.sql.
import { supabase } from './supabase';
import { addJournalEntry, type JournalKind } from './journal.ts';
// Les calculs de dates (prochaine fois, retard…) sont dans schedule.ts
export { nextDue, isDue, repeatText, whenText } from '../schedule.ts';

export type Task = {
	id: string;
	garden_id: string;
	planting_id: string | null;
	title: string;
	journal_kind: JournalKind; // le type de note ajoutée au journal quand c'est fait
	starts_on: string; // 'AAAA-MM-JJ'
	every_days: number | null; // null : une seule fois
	ends_on: string | null; // null : sans fin
	last_done_on: string | null; // la dernière fois que c'est fait
	notes: string | null;
};

export type NewTask = Omit<Task, 'id' | 'last_done_on'>;

const COLUMNS = 'id, garden_id, planting_id, title, journal_kind, starts_on, every_days, ends_on, last_done_on, notes';

// --- La base ---

export async function listTasks(gardenId: string): Promise<Task[]> {
	const { data, error } = await supabase
		.from('tasks')
		.select(COLUMNS)
		.eq('garden_id', gardenId)
		.order('starts_on');
	if (error) throw new Error(error.message);
	return data;
}

export async function createTask(task: NewTask): Promise<void> {
	const { error } = await supabase.from('tasks').insert(task);
	if (error) throw new Error(error.message);
}

export async function updateTask(id: string, fields: Partial<NewTask>): Promise<void> {
	const { error } = await supabase.from('tasks').update(fields).eq('id', id);
	if (error) throw new Error(error.message);
}

export async function deleteTask(id: string): Promise<void> {
	const { error } = await supabase.from('tasks').delete().eq('id', id);
	if (error) throw new Error(error.message);
}

// « Fait » : la tâche est notée faite aujourd'hui et, si elle concerne une
// plantation, une note est ajoutée à son journal (le carnet garde la trace).
export async function markDone(task: Task, day: string): Promise<void> {
	if (task.planting_id) {
		await addJournalEntry(task.planting_id, {
			entry_on: day,
			kind: task.journal_kind,
			body: task.notes ? `${task.title} (${task.notes})` : task.title,
			photo_path: null
		});
	}
	const { error } = await supabase.from('tasks').update({ last_done_on: day }).eq('id', task.id);
	if (error) throw new Error(error.message);
}
