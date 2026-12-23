// La météo du jardin, avec Open-Meteo : un service gratuit, sans compte ni clé.
//   - on trouve une fois la position de la commune du jardin (géocodage),
//     puis on la garde dans la base (gardens.latitude, longitude) ;
//   - on demande les températures min et max des 7 prochains jours ;
//   - on les compare à ce que supportent les plantes en place.
import { supabase } from './supabase';
import type { DayForecast, PlantLimits, RainDay } from '../weather-alerts.ts';

type Position = { latitude: number; longitude: number; town: string };

// La position du jardin : celle gardée dans la base, sinon on la cherche à partir
// de la commune et on la range. null : pas de commune, ou commune introuvable.
export async function gardenPosition(gardenId: string): Promise<Position | null> {
	const { data, error } = await supabase
		.from('gardens')
		.select('town, latitude, longitude')
		.eq('id', gardenId)
		.single();
	if (error) throw new Error(error.message);
	if (!data.town) return null;
	if (data.latitude !== null && data.longitude !== null) {
		return { latitude: data.latitude, longitude: data.longitude, town: data.town };
	}
	const found = await findTown(data.town);
	if (!found) throw new TownNotFound(data.town);
	// On la garde pour la prochaine fois (sans bloquer si ça échoue)
	await supabase.from('gardens').update(found).eq('id', gardenId);
	return { ...found, town: data.town };
}

// La commune n'a pas été trouvée : la page peut le dire clairement
export class TownNotFound extends Error {}

// Trouver une commune (ou un code postal) → sa position.
//   1. Le service officiel des communes françaises (geo.api.gouv.fr) : il connaît les
//      noms actuels, y compris les communes nouvelles (« Belleville-en-Beaujolais »,
//      née en 2019, qu'Open-Meteo ne connaît que sous son ancien nom) ;
//   2. sinon, celui d'Open-Meteo, pour les communes hors de France.
export async function findTown(town: string): Promise<{ latitude: number; longitude: number } | null> {
	const query = town.trim();
	// encodeURIComponent : les espaces et accents du nom deviennent sûrs dans une adresse
	const param = /^\d{5}$/.test(query) ? `codePostal=${query}` : `nom=${encodeURIComponent(query)}`;
	try {
		const response = await fetch(`https://geo.api.gouv.fr/communes?${param}&fields=centre&boost=population&limit=1`);
		const commune = response.ok ? (await response.json())[0] : undefined;
		// centre : un point GeoJSON, dont les coordonnées sont [longitude, latitude]
		if (commune?.centre) return { latitude: commune.centre.coordinates[1], longitude: commune.centre.coordinates[0] };
	} catch {
		// Service indisponible : on essaie l'autre
	}
	const response = await fetch(
		`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=fr`
	);
	if (!response.ok) throw new Error('Recherche de la commune impossible pour le moment.');
	const found = (await response.json()).results?.[0];
	return found ? { latitude: found.latitude, longitude: found.longitude } : null;
}

// La météo des 7 jours passés (pour le rappel d'arrosage : a-t-il plu ?) et les
// prévisions des 7 prochains jours. Gardée une heure en mémoire : inutile de
// redemander à chaque changement de page.
type WeatherDay = DayForecast & RainDay;
const cache = new Map<string, { at: number; days: WeatherDay[] }>();
export async function forecast(latitude: number, longitude: number): Promise<WeatherDay[]> {
	const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < 3_600_000) return hit.days;
	const url =
		`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
		'&daily=temperature_2m_min,temperature_2m_max,precipitation_sum&timezone=auto&past_days=7&forecast_days=7';
	const response = await fetch(url);
	if (!response.ok) throw new Error('Météo indisponible pour le moment.');
	const daily = (await response.json()).daily;
	// Open-Meteo renvoie des listes parallèles : les dates, les min, les max, la pluie
	const days: WeatherDay[] = daily.time.map((day: string, i: number) => ({
		day,
		min: daily.temperature_2m_min[i],
		max: daily.temperature_2m_max[i],
		rain: daily.precipitation_sum?.[i] ?? 0
	}));
	cache.set(key, { at: Date.now(), days });
	return days;
}

// Les plantes en place dans le jardin, avec les températures que supporte leur
// variété, et leur protection contre le froid (voir protection.ts)
export async function plantLimits(gardenId: string, today: string): Promise<PlantLimits[]> {
	const { data, error } = await supabase
		.from('plantings')
		.select('id, protected_until, location:locations(name), variety:varieties(name, min_temp_c, max_temp_c, species:species(name))')
		.eq('garden_id', gardenId)
		.eq('status', 'active');
	if (error) throw new Error(error.message);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return data.map((row: any) => ({
		id: row.id,
		place: row.location?.name ?? '',
		name: row.variety.name === 'Commune' ? row.variety.species.name : `${row.variety.species.name} ${row.variety.name}`,
		min: row.variety.min_temp_c === null ? null : Number(row.variety.min_temp_c),
		max: row.variety.max_temp_c === null ? null : Number(row.variety.max_temp_c),
		// Les dates 'AAAA-MM-JJ' se comparent comme du texte
		coldProtected: !!row.protected_until && row.protected_until >= today
	}));
}
