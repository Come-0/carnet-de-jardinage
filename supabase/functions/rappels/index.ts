// =============================================================
// Carnet de Jardinage : la fonction « rappels » (Supabase Edge Function)
//
// Lancée toutes les heures par Supabase (voir 15_rappels_programmes.sql). Pour
// chaque téléphone abonné dont c'est l'heure (10 h par défaut, heure de Paris) :
//   - les tâches à faire aujourd'hui (ou en retard) dans ses jardins ;
//   - les plantes qui risquent d'avoir trop froid ou trop chaud dans les 7 jours ;
// puis une seule notification qui résume le tout. Rien à dire : pas de notification.
//
// Ce fichier se suffit à lui-même (aucune bibliothèque à installer) : il se colle
// tel quel dans l'éditeur de fonctions de Supabase.
//
// Les secrets (Edge Functions → Secrets) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY : la paire de clés des notifications
//   VAPID_SUBJECT : « mailto:ton@adresse » (les services de notification peuvent écrire en cas de souci)
//   CRON_SECRET : un mot de passe au hasard, le même que dans 15_rappels_programmes.sql
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis d'office par Supabase.
// =============================================================

// Des octets (Uint8Array posé sur un ArrayBuffer ordinaire, ce qu'attend crypto.subtle)
type Bytes = Uint8Array<ArrayBuffer>;

// --- Petits outils : base64url (le base64 des adresses web : - et _ au lieu de + et /) ---

export function toBase64Url(bytes: Bytes): string {
	let text = '';
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Bytes {
	const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
	return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function concat(...parts: Bytes[]): Bytes {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}

const text = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));

// HKDF (RFC 5869) : fabrique une clé de `bytes` octets à partir d'un secret, d'un « sel » et d'un contexte
async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
	const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
	return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

// --- La signature VAPID : prouve aux services de notification que le message vient de nous ---
// Un petit jeton JWT signé avec notre clé privée (ES256), valable 12 heures.
export async function vapidHeader(endpoint: string, publicKey: string, privateKey: string, subject: string): Promise<string> {
	const pub = fromBase64Url(publicKey); // 65 octets : 0x04, puis x (32 octets), puis y (32 octets)
	const key = await crypto.subtle.importKey(
		'jwk',
		{ kty: 'EC', crv: 'P-256', d: privateKey, x: toBase64Url(pub.slice(1, 33)), y: toBase64Url(pub.slice(33, 65)), ext: true },
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);
	const header = toBase64Url(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
	const claims = toBase64Url(
		text(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }))
	);
	const signature = new Uint8Array(
		await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${header}.${claims}`))
	);
	return `vapid t=${header}.${claims}.${toBase64Url(signature)}, k=${publicKey}`;
}

// --- Le chiffrement du message (RFC 8291, « aes128gcm ») ---
// Seul le téléphone destinataire peut le lire : Google ou Mozilla, qui le
// transmettent, ne voient qu'une suite d'octets.
export async function encryptPayload(payload: string, p256dh: string, authSecret: string): Promise<Bytes> {
	const uaPublic = fromBase64Url(p256dh); // la clé publique du téléphone
	const auth = fromBase64Url(authSecret);
	// Une paire de clés jetable, juste pour ce message
	const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
	const localPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
	const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
	// Le secret commun (Diffie-Hellman) : le téléphone saura le recalculer de son côté
	const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
	const ikm = await hkdf(auth, shared, concat(text('WebPush: info\0'), uaPublic, localPublic), 32);
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const cek = await hkdf(salt, ikm, text('Content-Encoding: aes128gcm\0'), 16);
	const nonce = await hkdf(salt, ikm, text('Content-Encoding: nonce\0'), 12);
	// Le message, suivi de l'octet 2 (« dernier morceau »), chiffré en AES-GCM
	const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
	const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(text(payload), new Uint8Array([2]))));
	// L'en-tête : le sel, la taille des morceaux (4096), puis notre clé jetable
	const header = new Uint8Array(16 + 4 + 1 + 65);
	header.set(salt, 0);
	new DataView(header.buffer).setUint32(16, 4096);
	header[20] = 65;
	header.set(localPublic, 21);
	return concat(header, cipher);
}

// Envoie une notification. Renvoie le code de réponse : 201 = parti ;
// 404 ou 410 = ce téléphone s'est désabonné (on l'oubliera).
export async function sendPush(
	subscription: { endpoint: string; p256dh: string; auth: string },
	message: { title: string; body: string; url?: string },
	vapid: { publicKey: string; privateKey: string; subject: string }
): Promise<number> {
	const body = await encryptPayload(JSON.stringify(message), subscription.p256dh, subscription.auth);
	const response = await fetch(subscription.endpoint, {
		method: 'POST',
		headers: {
			Authorization: await vapidHeader(subscription.endpoint, vapid.publicKey, vapid.privateKey, vapid.subject),
			'Content-Encoding': 'aes128gcm',
			'Content-Type': 'application/octet-stream',
			TTL: '86400', // si le téléphone est éteint, le message attend jusqu'à 24 h
			Urgency: 'normal'
		},
		body
	});
	return response.status;
}

// --- Le calendrier des tâches et les alertes (les mêmes calculs que dans l'appli) ---

type Task = {
	garden_id: string;
	planting_id: string | null;
	title: string;
	starts_on: string;
	every_days: number | null;
	ends_on: string | null;
	last_done_on: string | null;
};

function addDays(isoDate: string, days: number): string {
	const date = new Date(`${isoDate}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

export function nextDue(task: Task): string | null {
	let next: string;
	if (!task.last_done_on) next = task.starts_on;
	else if (!task.every_days) return null;
	else {
		next = addDays(task.last_done_on, task.every_days);
		if (next < task.starts_on) next = task.starts_on;
	}
	if (task.ends_on && next > task.ends_on) return null;
	return next;
}

type Day = { day: string; min: number; max: number; rain?: number };
type Plant = { name: string; min: number | null; max: number | null; coldProtected?: boolean };
type Alert = { name: string; day: string; temp: number };

export function weatherAlerts(days: Day[], plants: Plant[]): { cold: Alert[]; heat: Alert[] } {
	const cold: Alert[] = [];
	const heat: Alert[] = [];
	const seen = new Set<string>();
	for (const plant of plants) {
		if (seen.has(plant.name)) continue;
		seen.add(plant.name);
		// Protégée du froid (voile, rentrée à l'abri…) : pas d'alerte de gel
		const c = plant.min === null || plant.coldProtected ? undefined : days.find((d) => d.min < plant.min!);
		if (c) cold.push({ name: plant.name, day: c.day, temp: c.min });
		const h = plant.max === null ? undefined : days.find((d) => d.max > plant.max!);
		if (h) heat.push({ name: plant.name, day: h.day, temp: h.max });
	}
	const order = (a: Alert, b: Alert) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'fr');
	return { cold: cold.sort(order), heat: heat.sort(order) };
}

// Le rappel d'arrosage : combien de jours de suite chauds (≥ minTemp) et secs
// (moins de 2 mm de pluie), en remontant depuis aujourd'hui, depuis le dernier arrosage
export function dryStreak(days: Day[], today: string, lastWatered: string | null, minTemp: number): { streak: number; hottest: number } {
	let streak = 0;
	let hottest = -Infinity;
	const past = days.filter((d) => d.day <= today).sort((a, b) => b.day.localeCompare(a.day));
	for (const d of past) {
		if (lastWatered && d.day <= lastWatered) break;
		if ((d.rain ?? 0) >= 2 || d.max < minTemp) break;
		streak++;
		hottest = Math.max(hottest, d.max);
	}
	return { streak, hottest };
}

// La date et l'heure locales d'un fuseau horaire : { day: '2026-12-21', hour: 10 }
export function localNow(timeZone: string, now = new Date()): { day: string; hour: number } {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
			.formatToParts(now)
			.map((p) => [p.type, p.value])
	);
	return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

const deg = (t: number) => `${Math.round(t)}`.replace('-', '−') + '\u00a0°C';
function dayName(day: string, today: string): string {
	if (day === today) return "aujourd'hui";
	if (day === addDays(today, 1)) return 'demain';
	return new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', timeZone: 'UTC' });
}

// Le texte de la notification pour un jardin (null : rien à signaler)
export function gardenSummary(
	tasks: Task[],
	names: Record<string, string>,
	alerts: { cold: Alert[]; heat: Alert[] },
	today: string,
	toPlant: string[] = [], // les plantations prévues pour aujourd'hui (ou avant)
	dry: { streak: number; hottest: number } | null = null // le rappel d'arrosage, s'il y a lieu
): string | null {
	const lines: string[] = [];
	if (dry) lines.push(`Arrosage : ${dry.streak} jours chauds et secs de suite (jusqu'à ${deg(dry.hottest)})`);
	if (toPlant.length > 0) lines.push('À planter : ' + toPlant.join(', '));
	const due = tasks.filter((t) => {
		const next = nextDue(t);
		return next !== null && next <= today;
	});
	if (due.length > 0) {
		lines.push(
			'À faire : ' +
				due.map((t) => (t.planting_id && names[t.planting_id] ? `${t.title} (${names[t.planting_id]})` : t.title)).join(', ')
		);
	}
	if (alerts.cold.length > 0) {
		lines.push('Froid : ' + alerts.cold.map((a) => `${a.name} ${dayName(a.day, today)} (${deg(a.temp)})`).join(', '));
	}
	if (alerts.heat.length > 0) {
		lines.push('Chaleur : ' + alerts.heat.map((a) => `${a.name} ${dayName(a.day, today)} (${deg(a.temp)})`).join(', '));
	}
	return lines.length ? lines.join('\n') : null;
}

// --- La base (par son interface web, avec la clé de service : elle voit tout) ---

// deno-lint-ignore no-explicit-any
const env = (name: string): string => (globalThis as any).Deno?.env.get(name) ?? '';

async function db(path: string, init: RequestInit = {}): Promise<any> {
	const key = env('SUPABASE_SERVICE_ROLE_KEY');
	const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, {
		...init,
		headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) }
	});
	if (!response.ok) throw new Error(`${path} : ${response.status} ${await response.text()}`);
	return response.status === 204 ? null : response.json();
}

const inList = (ids: string[]) => `in.(${ids.join(',')})`;

// Les prévisions des 7 jours (Open-Meteo, gratuit, sans clé)
async function forecast(latitude: number, longitude: number): Promise<Day[]> {
	const url =
		`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
		'&daily=temperature_2m_min,temperature_2m_max,precipitation_sum&timezone=auto&past_days=7&forecast_days=7';
	const daily = (await (await fetch(url)).json()).daily;
	return daily.time.map((day: string, i: number) => ({
		day,
		min: daily.temperature_2m_min[i],
		max: daily.temperature_2m_max[i],
		rain: daily.precipitation_sum?.[i] ?? 0
	}));
}

// Le message du jour pour une personne : un jardin, ou plusieurs (chacun nommé)
async function messageFor(userId: string, today: string): Promise<{ body: string; url: string } | null> {
	const memberships: { garden_id: string }[] = await db(`garden_members?select=garden_id&user_id=eq.${userId}`);
	const ids = memberships.map((m) => m.garden_id);
	if (ids.length === 0) return null;
	const gardens: {
		id: string;
		name: string;
		latitude: number | null;
		longitude: number | null;
		watering_alert: boolean;
		watering_days: number;
		watering_min_temp: number;
		last_watered_on: string | null;
	}[] = await db(
		`gardens?select=id,name,latitude,longitude,watering_alert,watering_days,watering_min_temp,last_watered_on&id=${inList(ids)}`
	);
	const tasks: Task[] = await db(`tasks?select=*&garden_id=${inList(ids)}`);
	const plantings = await db(
		`plantings?select=id,garden_id,status,planted_on,protected_until,location:locations(name),variety:varieties(name,min_temp_c,max_temp_c,species:species(name))&garden_id=${inList(ids)}&status=in.(planned,active)`
	);
	// deno-lint-ignore no-explicit-any
	const nameOf = (p: any) => (p.variety.name === 'Commune' ? p.variety.species.name : `${p.variety.species.name} ${p.variety.name}`);
	// deno-lint-ignore no-explicit-any
	const names: Record<string, string> = Object.fromEntries(plantings.map((p: any) => [p.id, nameOf(p)]));

	const parts: string[] = [];
	let firstGarden = '';
	for (const garden of gardens) {
		let alerts = { cold: [] as Alert[], heat: [] as Alert[] };
		let dry: { streak: number; hottest: number } | null = null;
		if (garden.latitude !== null && garden.longitude !== null) {
			const plants: Plant[] = plantings
				// deno-lint-ignore no-explicit-any
				.filter((p: any) => p.garden_id === garden.id && p.status === 'active')
				// deno-lint-ignore no-explicit-any
				.map((p: any) => ({
					name: nameOf(p),
					min: p.variety.min_temp_c === null ? null : Number(p.variety.min_temp_c),
					max: p.variety.max_temp_c === null ? null : Number(p.variety.max_temp_c),
					coldProtected: !!p.protected_until && p.protected_until >= today
				}));
			// La météo n'est demandée que si elle sert : des plantes à surveiller, ou l'arrosage
			if (plants.some((p) => p.min !== null || p.max !== null) || garden.watering_alert) {
				try {
					const days = await forecast(garden.latitude, garden.longitude);
					alerts = weatherAlerts(days.filter((d) => d.day >= today), plants);
					if (garden.watering_alert) {
						const found = dryStreak(days, today, garden.last_watered_on, Number(garden.watering_min_temp));
						if (found.streak >= garden.watering_days) dry = found;
					}
				} catch {
					// Météo indisponible : on envoie quand même les tâches
				}
			}
		}
		// Les plantations prévues pour aujourd'hui, ou dont la date est passée
		const toPlant = plantings
			// deno-lint-ignore no-explicit-any
			.filter((p: any) => p.garden_id === garden.id && p.status === 'planned' && p.planted_on <= today)
			// deno-lint-ignore no-explicit-any
			.map((p: any) => (p.location?.name ? `${nameOf(p)} (${p.location.name})` : nameOf(p)));
		const summary = gardenSummary(tasks.filter((t) => t.garden_id === garden.id), names, alerts, today, toPlant, dry);
		if (!summary) continue;
		if (!firstGarden) firstGarden = garden.id;
		parts.push(gardens.length > 1 ? `${garden.name}\n${summary}` : summary);
	}
	// url : relative à l'adresse de l'appli (le service worker la complète)
	return parts.length ? { body: parts.join('\n\n'), url: `jardins/${firstGarden}` } : null;
}

type Subscription = {
	id: string;
	user_id: string;
	endpoint: string;
	p256dh: string;
	auth: string;
	notify_hour: number;
	time_zone: string;
	last_sent_on: string | null;
};

// Envoie à une liste d'abonnements ; oublie ceux qui ne répondent plus
async function deliver(subscriptions: Subscription[], build: (s: Subscription) => Promise<{ title: string; body: string; url?: string } | null>) {
	// trim() : un espace ou un retour à la ligne collé avec la clé suffirait à la casser
	const vapid = {
		publicKey: env('VAPID_PUBLIC_KEY').trim(),
		privateKey: env('VAPID_PRIVATE_KEY').trim(),
		subject: env('VAPID_SUBJECT').trim()
	};
	let sent = 0;
	for (const subscription of subscriptions) {
		const message = await build(subscription);
		if (!message) continue;
		let status: number;
		try {
			status = await sendPush(subscription, message, vapid);
		} catch (error) {
			throw new Error(`clé VAPID illisible (vérifie VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY) : ${(error as Error).message}`);
		}
		if (status === 404 || status === 410) {
			await db(`push_subscriptions?id=eq.${subscription.id}`, { method: 'DELETE' });
		} else if (status < 300) {
			sent++;
		} else {
			// 403 le plus souvent : la clé publique de l'appli n'est pas celle de la paire
			console.error('Notification refusée', status, subscription.endpoint.slice(0, 40));
		}
	}
	return sent;
}

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-cron-secret'
};
const reply = (data: unknown, status = 200) =>
	new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export async function handle(request: Request): Promise<Response> {
	if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
	// Un secret oublié : on le dit tout de suite, par son nom
	const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'CRON_SECRET'].filter(
		(name) => !env(name)
	);
	if (missing.length) return reply({ error: `secret(s) manquant(s) dans Supabase : ${missing.join(', ')}` }, 500);
	try {
		// 1. Le lancement programmé (toutes les heures) : protégé par le mot de passe CRON_SECRET
		if (request.headers.get('x-cron-secret')) {
			if (request.headers.get('x-cron-secret') !== env('CRON_SECRET')) return reply({ error: 'refusé' }, 401);
			const all: Subscription[] = await db('push_subscriptions?select=*');
			// Ceux dont c'est l'heure, et qui n'ont pas déjà eu leur rappel aujourd'hui
			const due = all.filter((s) => {
				const now = localNow(s.time_zone);
				return now.hour === s.notify_hour && s.last_sent_on !== now.day;
			});
			const sent = await deliver(due, async (s) => {
				const today = localNow(s.time_zone).day;
				await db(`push_subscriptions?id=eq.${s.id}`, { method: 'PATCH', body: JSON.stringify({ last_sent_on: today }) });
				const message = await messageFor(s.user_id, today);
				return message && { title: 'Au jardin aujourd\'hui', ...message };
			});
			return reply({ checked: due.length, sent });
		}

		// 2. Le bouton « Essayer » de l'appli : la personne connectée reçoit un essai tout de suite
		const token = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
		const userResponse = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
			headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: `Bearer ${token}` }
		});
		if (!userResponse.ok) return reply({ error: 'connexion requise' }, 401);
		const user = await userResponse.json();
		const mine: Subscription[] = await db(`push_subscriptions?select=*&user_id=eq.${user.id}`);
		if (mine.length === 0) return reply({ error: 'aucun téléphone abonné' }, 400);
		const sent = await deliver(mine, async (s) => {
			const message = await messageFor(s.user_id, localNow(s.time_zone).day);
			return message
				? { title: 'Essai : au jardin aujourd\'hui', ...message }
				: { title: 'Les rappels fonctionnent', body: "Rien à faire aujourd'hui. Tu recevras un rappel les jours où il y a quelque chose." };
		});
		return reply({ sent });
	} catch (error) {
		console.error(error);
		return reply({ error: (error as Error).message }, 500);
	}
}

// Dans Supabase (Deno), on démarre le serveur ; pendant les tests (Node), non
// deno-lint-ignore no-explicit-any
(globalThis as any).Deno?.serve(handle);
