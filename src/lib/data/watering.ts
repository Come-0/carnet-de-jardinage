// Le rappel d'arrosage par temps chaud et sec, réglé pour tout le jardin.
// Voir supabase/18_rappel_arrosage.sql et dryStreak dans weather-alerts.ts.
import { supabase } from './supabase';

export type WateringSettings = {
	watering_alert: boolean; // activé ?
	watering_days: number; // après combien de jours chauds et secs de suite
	watering_min_temp: number; // à partir de quelle température (°C)
	last_watered_on: string | null; // le dernier arrosage signalé
};

// Les réglages du jardin (null si le script 18 n'a pas encore été lancé)
export async function getWatering(gardenId: string): Promise<WateringSettings | null> {
	const { data, error } = await supabase
		.from('gardens')
		.select('watering_alert, watering_days, watering_min_temp, last_watered_on')
		.eq('id', gardenId)
		.single();
	if (error) return null;
	return { ...data, watering_min_temp: Number(data.watering_min_temp) };
}

export async function saveWatering(
	gardenId: string,
	settings: Pick<WateringSettings, 'watering_alert' | 'watering_days' | 'watering_min_temp'>
): Promise<void> {
	const { error } = await supabase.from('gardens').update(settings).eq('id', gardenId);
	if (error) throw new Error(error.message);
}

// « J'ai arrosé » : le rappel tombe pour tous les membres du jardin
export async function markWatered(gardenId: string, day: string): Promise<void> {
	const { data } = await supabase.auth.getUser();
	const { error } = await supabase
		.from('gardens')
		.update({ last_watered_on: day, last_watered_by: data.user?.id ?? null })
		.eq('id', gardenId);
	if (error) throw new Error(error.message);
}
