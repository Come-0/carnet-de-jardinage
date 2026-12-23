// Les alertes météo : quelles plantes risquent d'avoir trop froid ou trop chaud
// dans les jours qui viennent ? Une fonction « pure » (ni réseau ni écran).

// Une journée de prévisions : sa date ('AAAA-MM-JJ'), ses températures min et max (°C)
export type DayForecast = { day: string; min: number; max: number };

// Une plante en place, avec ce qu'elle supporte (null : pas renseigné).
// id : la plantation ; place : son emplacement ; coldProtected : protégée du froid
// (voile, rentrée à l'abri…) : plus d'alerte de gel pour elle.
export type PlantLimits = {
	id?: string;
	place?: string;
	name: string;
	min: number | null;
	max: number | null;
	coldProtected?: boolean;
};

// Une alerte : pour une plante, le premier jour à risque et la température ce jour-là.
// plants : les plantations concernées (plusieurs pieds de la même variété)
export type PlantAlert = {
	name: string;
	day: string;
	temp: number;
	limit: number;
	plants: { id: string; place: string }[];
};

// Pour chaque plante, le PREMIER jour où la prévision dépasse ce qu'elle supporte.
// Une plante n'apparaît qu'une fois par type d'alerte (froid ou chaud), pour que le
// bandeau reste court. Les plantes sont rangées par jour, puis par nom.
export function weatherAlerts(
	days: DayForecast[],
	plants: PlantLimits[]
): { cold: PlantAlert[]; heat: PlantAlert[] } {
	const cold: PlantAlert[] = [];
	const heat: PlantAlert[] = [];
	// Deux pieds de la même variété : une seule ligne, qui liste les deux
	const add = (list: PlantAlert[], plant: PlantLimits, day: DayForecast, temp: number, limit: number) => {
		const found = list.find((a) => a.name === plant.name);
		const where = plant.id ? [{ id: plant.id, place: plant.place ?? '' }] : [];
		if (found) found.plants.push(...where);
		else list.push({ name: plant.name, day: day.day, temp, limit, plants: where });
	};
	for (const plant of plants) {
		// Protégée du froid : pas d'alerte de gel (la chaleur reste surveillée)
		if (plant.min !== null && !plant.coldProtected) {
			const day = days.find((d) => d.min < plant.min!);
			if (day) add(cold, plant, day, day.min, plant.min);
		}
		if (plant.max !== null) {
			const day = days.find((d) => d.max > plant.max!);
			if (day) add(heat, plant, day, day.max, plant.max);
		}
	}
	const order = (a: PlantAlert, b: PlantAlert) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'fr');
	return { cold: cold.sort(order), heat: heat.sort(order) };
}

// --- Le rappel d'arrosage ---

// Une journée avec sa pluie (mm). Les prévisions donnent aussi les jours passés.
export type RainDay = { day: string; max: number; rain: number };

// En dessous de 2 mm, une pluie ne compte pas : elle ne mouille que la surface
export const RAIN_MM = 2;

// Combien de jours de suite, en remontant depuis aujourd'hui, ont été chauds (au
// moins minTemp) et secs (moins de 2 mm de pluie) ? Une pluie, un jour plus frais
// ou un arrosage signalé arrêtent le compte. hottest : la plus forte chaleur de la série.
export function dryStreak(
	days: RainDay[],
	today: string,
	lastWatered: string | null,
	minTemp: number
): { streak: number; hottest: number } {
	let streak = 0;
	let hottest = -Infinity;
	// Du plus récent au plus ancien, sans les jours à venir
	const past = days.filter((d) => d.day <= today).sort((a, b) => b.day.localeCompare(a.day));
	for (const d of past) {
		if (lastWatered && d.day <= lastWatered) break; // arrosé ce jour-là (ou après)
		if (d.rain >= RAIN_MM || d.max < minTemp) break;
		streak++;
		hottest = Math.max(hottest, d.max);
	}
	return { streak, hottest };
}
