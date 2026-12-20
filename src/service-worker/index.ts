// Le « service worker » : un petit programme que le navigateur garde à côté de
// l'appli, même fermée. SvelteKit l'installe tout seul (ce fichier suffit).
// Il sert à deux choses :
//   1. ouvrir l'appli sans réseau (ou avec un réseau faible au fond du jardin) :
//      les fichiers de l'appli sont gardés dans un cache ; les données, elles,
//      viennent toujours de Supabase ;
//   2. afficher les notifications (rappels de tâches, alertes météo) envoyées
//      par le serveur, même quand l'appli est fermée.
// (Ses réglages TypeScript sont à part, dans tsconfig.json à côté : un service
// worker n'a pas de fenêtre ni de page, seulement les outils d'un « worker ».)
import { self } from '$app/service-worker';
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';

// `self` est le service worker lui-même (et non une fenêtre)
const sw = self;

// L'adresse de base de l'appli (« /carnet-de-jardinage/ » sur GitHub Pages) : c'est
// la portée du service worker. Les chemins du manifeste sont relatifs à elle.
const BASE = new URL(sw.registration.scope).pathname;
const full = (path: string) => BASE + path.replace(/^\//, ''); // '_app/x.js' → '/carnet-de-jardinage/_app/x.js'

// Un cache par version de l'appli : une nouvelle mise en ligne repart à neuf
const CACHE = `carnet-${version}`;
// La « coquille » : la page de secours 404.html, que GitHub Pages sert pour toute
// adresse inconnue (/jardins/…). Ses chemins vers le code sont complets : elle peut
// ouvrir n'importe quelle page de l'appli, hors ligne aussi. (Les autres pages
// préparées ont des chemins relatifs, valables seulement à leur propre adresse.)
const SHELL = full('404.html');
// Les fichiers de l'appli : le code, les fichiers fixes (icônes…), les pages, la coquille
const ASSETS = [...[...immutable, ...assets, ...prerendered].map((file) => full(file.path)), SHELL];

sw.addEventListener('install', (event) => {
	// waitUntil : le navigateur attend la fin du travail avant de continuer
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			// Fichier par fichier : si l'un manque, les autres sont quand même gardés
			// (cache.addAll échouerait en entier pour un seul fichier introuvable)
			await Promise.all(ASSETS.map((path) => cache.add(path).catch(() => undefined)));
			// La coquille : certains serveurs la renvoient avec le code « 404 introuvable »
			// (c'est son nom !), que cache.add refuse. On la range quand même, en « 200 ».
			try {
				const shell = await fetch(SHELL);
				if ((shell.headers.get('content-type') ?? '').includes('html')) {
					await cache.put(SHELL, new Response(await shell.blob(), { status: 200, headers: shell.headers }));
				}
			} catch {
				// Sans réseau à l'installation : on réessaiera à la prochaine version
			}
			await sw.skipWaiting(); // la nouvelle version prend la main tout de suite
		})()
	);
});

sw.addEventListener('activate', (event) => {
	// On efface les caches des anciennes versions
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	// Seulement les fichiers de l'appli : Supabase, la météo… passent sans s'arrêter
	if (url.origin !== sw.location.origin) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			// Un fichier de l'appli : on le sert depuis le cache (il ne change pas)
			if (ASSETS.includes(url.pathname)) {
				const cached = await cache.match(url.pathname);
				if (cached) return cached;
			}
			// Le reste : le réseau d'abord ; sans réseau, la page en cache, ou la coquille
			try {
				return await fetch(request);
			} catch (error) {
				const cached = (await cache.match(request)) ?? (request.mode === 'navigate' ? await cache.match(SHELL) : undefined);
				if (cached) return cached;
				throw error;
			}
		})()
	);
});

// --- Les notifications ---

// Une notification arrive du serveur : { title, body, url }
sw.addEventListener('push', (event) => {
	let data: { title?: string; body?: string; url?: string } = {};
	try {
		data = event.data?.json() ?? {};
	} catch {
		data = { body: event.data?.text() };
	}
	event.waitUntil(
		sw.registration.showNotification(data.title ?? 'Carnet de jardinage', {
			body: data.body ?? '',
			icon: full('icons/icon-192.png'),
			badge: full('icons/icon-192.png'),
			data: { url: data.url ?? '' },
			tag: 'carnet-du-jour' // une nouvelle notification du jour remplace la précédente
		})
	);
});

// Un toucher sur la notification : on ouvre l'appli (ou on revient dessus) à la bonne page
sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	// L'adresse envoyée est relative à l'appli (« jardins/… ») : on la complète avec sa base
	const target = new URL(event.notification.data?.url ?? '', sw.registration.scope).href;
	event.waitUntil(
		(async () => {
			const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
			const open = windows.find((client) => client.url.startsWith(sw.location.origin + BASE));
			if (open) {
				await open.focus();
				return open.navigate(target);
			}
			return sw.clients.openWindow(target);
		})()
	);
});
