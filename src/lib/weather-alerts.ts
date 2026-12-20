// Les alertes météo : quelles plantes risquent d'avoir trop froid ou trop chaud
// dans les jours qui viennent ? Une fonction « pure » (ni réseau ni écran).

// Une journée de prévisions : sa date ('AAAA-MM-JJ'), ses températures min et max (°C)
export type DayForecast = { day: string; min: number; max: number };

// Une plante en place, avec ce qu'elle supporte (null : pas renseigné)
export type PlantLimits = { name: string; min: number | null; max: number | null };

// Une alerte : pour une plante, le premier jour à risque et la température ce jour-là
export type PlantAlert = { name: string; day: string; temp: number; limit: number };

// Pour chaque plante, le PREMIER jour où la prévision dépasse ce qu'elle supporte.
// Une plante n'apparaît qu'une fois par type d'alerte (froid ou chaud), pour que le
// bandeau reste court. Les plantes sont rangées par jour, puis par nom.
export function weatherAlerts(
	days: DayForecast[],
	plants: PlantLimits[]
): { cold: PlantAlert[]; heat: PlantAlert[] } {
	const cold: PlantAlert[] = [];
	const heat: PlantAlert[] = [];
	const seen = new Set<string>(); // deux pieds de la même variété : une seule ligne
	for (const plant of plants) {
		if (seen.has(plant.name)) continue;
		seen.add(plant.name);
		if (plant.min !== null) {
			const day = days.find((d) => d.min < plant.min!);
			if (day) cold.push({ name: plant.name, day: day.day, temp: day.min, limit: plant.min });
		}
		if (plant.max !== null) {
			const day = days.find((d) => d.max > plant.max!);
			if (day) heat.push({ name: plant.name, day: day.day, temp: day.max, limit: plant.max });
		}
	}
	const order = (a: PlantAlert, b: PlantAlert) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'fr');
	return { cold: cold.sort(order), heat: heat.sort(order) };
}
