// Les notifications sur ce téléphone : s'abonner, se désabonner, changer l'heure.
//
// Le principe : le navigateur fournit une « adresse d'abonnement » (chez Google ou
// Mozilla) et deux clés. On les range dans Supabase (push_subscriptions) ; chaque
// heure, la fonction « rappels » regarde qui doit recevoir son rappel et l'envoie.
// Voir supabase/14_notifications.sql et supabase/functions/rappels/index.ts.
import { PUBLIC_VAPID_KEY } from '$app/env/public';
import { supabase } from './supabase';

export type PushState =
	| 'unsupported' // ce navigateur ne sait pas recevoir de notifications
	| 'not-configured' // la clé publique n'est pas encore réglée (PUBLIC_VAPID_KEY)
	| 'denied' // la personne a refusé les notifications pour ce site
	| 'off' // pas abonné sur ce téléphone
	| 'on'; // abonné

export function pushSupported(): boolean {
	return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// L'abonnement de ce navigateur, s'il existe
async function currentSubscription(): Promise<PushSubscription | null> {
	const registration = await navigator.serviceWorker.ready;
	return registration.pushManager.getSubscription();
}

export async function pushState(): Promise<PushState> {
	if (!pushSupported()) return 'unsupported';
	if (!PUBLIC_VAPID_KEY) return 'not-configured';
	if (Notification.permission === 'denied') return 'denied';
	return (await currentSubscription()) ? 'on' : 'off';
}

// La clé publique VAPID (texte base64url) → les octets que veut le navigateur
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
	const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
	return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

// Un petit nom pour reconnaître l'appareil dans la liste (« Firefox · Android »)
function deviceName(): string {
	const ua = navigator.userAgent;
	const browser = /Firefox/.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Navigateur';
	const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Linux';
	return `${browser} · ${system}`;
}

// S'abonner : demande la permission, puis range l'abonnement dans Supabase
export async function subscribe(hour: number): Promise<void> {
	const permission = await Notification.requestPermission();
	if (permission !== 'granted') throw new Error("Les notifications n'ont pas été autorisées.");
	const registration = await navigator.serviceWorker.ready;
	const subscription =
		(await registration.pushManager.getSubscription()) ??
		(await registration.pushManager.subscribe({
			userVisibleOnly: true, // chaque message reçu s'affiche (obligatoire)
			applicationServerKey: keyBytes(PUBLIC_VAPID_KEY)
		}));
	const json = subscription.toJSON();
	// upsert : ajoute la ligne, ou la met à jour si ce téléphone est déjà inscrit
	const { error } = await supabase.from('push_subscriptions').upsert(
		{
			endpoint: json.endpoint,
			p256dh: json.keys?.p256dh,
			auth: json.keys?.auth,
			notify_hour: hour,
			time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, // ex. 'Europe/Paris'
			device: deviceName()
		},
		{ onConflict: 'endpoint' }
	);
	if (error) throw new Error(error.message);
}

// Se désabonner : prévient le navigateur et efface la ligne dans Supabase
export async function unsubscribe(): Promise<void> {
	const subscription = await currentSubscription();
	if (!subscription) return;
	await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
	await subscription.unsubscribe();
}

// L'heure du rappel enregistrée pour ce téléphone (10 par défaut)
export async function savedHour(): Promise<number> {
	const subscription = await currentSubscription();
	if (!subscription) return 10;
	const { data } = await supabase
		.from('push_subscriptions')
		.select('notify_hour')
		.eq('endpoint', subscription.endpoint)
		.maybeSingle();
	return data?.notify_hour ?? 10;
}

export async function changeHour(hour: number): Promise<void> {
	const subscription = await currentSubscription();
	if (!subscription) return;
	const { error } = await supabase.from('push_subscriptions').update({ notify_hour: hour }).eq('endpoint', subscription.endpoint);
	if (error) throw new Error(error.message);
}

// « Essayer » : la fonction envoie tout de suite un rappel à mes téléphones
export async function sendTest(): Promise<void> {
	const { error } = await supabase.functions.invoke('rappels', { body: { test: true } });
	if (error) throw new Error("L'essai n'a pas pu partir : la fonction « rappels » est-elle bien en place dans Supabase ?");
}
