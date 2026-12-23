<!--
	« Plus » : tout ce qui sert rarement, rangé à l'écart des gestes de tous
	les jours (c'est l'« affichage progressif ») :
	réglages et dessin du jardin, catalogue, mes jardins, sauvegarde, compte.
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { resolve } from '$app/paths';
	import type { ComponentProps } from 'svelte';
	import { session } from '#lib/session.svelte.ts';
	import { myGardens, currentGardenId } from '#lib/gardens.svelte.ts';
	import { signOut } from '#lib/data/auth.ts';
	import { exportAllData, downloadJson, exportWithPhotos, downloadBytes } from '#lib/data/export.ts';
	import { install, askInstall } from '#lib/install.svelte.ts';
	import { setTourSeen } from '#lib/tour.ts';
	import { goto } from '$app/navigation';
	import {
		pushState,
		subscribe,
		unsubscribe,
		savedHour,
		changeHour,
		sendTest,
		type PushState
	} from '#lib/data/notifications.ts';
	import { today } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';
	import NewGardenForm from '#lib/components/NewGardenForm.svelte';
	import { theme, setTheme, type ThemeChoice } from '#lib/theme.svelte.ts';

	const themeChoices: { value: ThemeChoice; label: string }[] = [
		{ value: 'auto', label: 'Automatique' },
		{ value: 'light', label: 'Clair' },
		{ value: 'dark', label: 'Sombre' }
	];

	const gardenId = $derived(currentGardenId());
	const garden = $derived(myGardens.list.find((g) => g.id === gardenId));

	let creating = $state(false); // le formulaire « nouveau jardin » est-il ouvert ?
	let message = $state('');

	// --- Rappels (notifications) sur ce téléphone ---
	let push = $state<PushState | null>(null); // null : pas encore vérifié
	let pushHour = $state(10);
	let pushBusy = $state(false);
	async function refreshPush() {
		push = await pushState();
		if (push === 'on') pushHour = await savedHour();
	}
	refreshPush().catch(() => (push = 'unsupported'));
	// Un petit enrobage : occupé pendant l'action, message en cas de réussite ou d'erreur
	async function pushAction(action: () => Promise<void>, done: string) {
		pushBusy = true;
		message = '';
		try {
			await action();
			message = done;
			await refreshPush();
		} catch (error) {
			message = (error as Error).message;
		} finally {
			pushBusy = false;
		}
	}

	// Sauvegarde complète : données + photos dans un zip
	let zipProgress = $state(''); // « Photos : 12 / 40 » pendant le téléchargement
	async function handleZipExport() {
		exportBusy = true;
		message = '';
		try {
			const result = await exportWithPhotos((done, total) => {
				zipProgress = total ? `Photos : ${done} / ${total}…` : 'Préparation…';
			});
			zipProgress = '';
			downloadBytes(result.zip, `carnet-de-jardinage-${today()}.zip`, 'application/zip');
			message =
				`Sauvegarde téléchargée, avec ${result.photoCount} photo(s).` +
				(result.missing.length ? ` ${result.missing.length} photo(s) introuvable(s), listées dans LISEZMOI.txt.` : '');
		} catch (error) {
			message = (error as Error).message;
		} finally {
			exportBusy = false;
			zipProgress = '';
		}
	}

	// Sauvegarde simple : seulement les données, dans un fichier JSON
	let exportBusy = $state(false);
	async function handleExport() {
		exportBusy = true;
		message = '';
		try {
			const data = await exportAllData();
			downloadJson(data, `carnet-de-jardinage-${today()}.json`);
			message = 'Sauvegarde téléchargée.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			exportBusy = false;
		}
	}

	async function handleSignOut() {
		try {
			await signOut();
		} catch (error) {
			message = (error as Error).message;
		}
	}
</script>

<div class="title-row">
	<h1>Plus</h1>
	<HelpButton topic="plus" />
</div>

<!--
	Une ligne de la liste : icône, texte, chevron. Un snippet, car il revient souvent.
	ComponentProps<typeof Icon>['name'] : « le type du champ name des propriétés
	d'Icon », c'est-à-dire un des noms d'icônes existants.
-->
{#snippet row(href: string, icon: ComponentProps<typeof Icon>['name'], label: string, detail = '')}
	<li>
		<a class="row-link" {href}>
			<Icon name={icon} />
			<span class="grow">{label}{#if detail}<small>{detail}</small>{/if}</span>
			<span class="chevron"><Icon name="chevron" /></span>
		</a>
	</li>
{/snippet}

{#if gardenId && garden}
	<h2>{garden.name}</h2>
	<ul class="rows">
		{@render row(
			resolve('/jardins/[id]/reglages', { id: gardenId }),
			'settings',
			'Réglages du jardin',
			'zones, emplacements, pots, membres'
		)}
		{@render row(
			resolve('/jardins/[id]?modifier=1', { id: gardenId }),
			'map',
			'Dessiner le plan',
			'contour, zones, bacs et pots'
		)}
		{@render row(
			resolve('/jardins/[id]/taches', { id: gardenId }),
			'bell',
			'Tâches',
			'engrais, arrosages, traitements à répéter'
		)}
		{@render row(
			resolve('/jardins/[id]/a-cloturer', { id: gardenId }),
			'check',
			'À clôturer',
			'plantations prévues, bilans'
		)}
	</ul>
{/if}

<h2>Plantes</h2>
<ul class="rows">
	{@render row(resolve('/graines'), 'seed', 'Mes graines', 'stock, à semer ce mois-ci')}
</ul>

<h2>Mes jardins</h2>
<ul class="rows">
	{#each myGardens.list as g (g.id)}
		{@render row(resolve('/jardins/[id]', { id: g.id }), 'garden', g.name, g.town ?? '')}
	{/each}
</ul>
{#if creating}
	<NewGardenForm oncancel={() => (creating = false)} />
{:else}
	<button type="button" class="secondary add-button" onclick={() => (creating = true)}>
		<Icon name="plus" size={18} /> Nouveau jardin
	</button>
{/if}

<h2>Rappels</h2>
<p>
	Une notification le matin, les jours où il y a quelque chose : les tâches du jour, et les plantes
	qui risquent d'avoir trop froid ou trop chaud.
</p>
{#if push === 'unsupported'}
	<p class="hint">Ce navigateur ne sait pas recevoir de notifications. Sur iPhone, installe d'abord l'appli sur l'écran d'accueil.</p>
{:else if push === 'not-configured'}
	<p class="hint">Les notifications ne sont pas encore réglées pour l'appli (clé PUBLIC_VAPID_KEY).</p>
{:else if push === 'denied'}
	<p class="hint">
		Les notifications sont bloquées pour ce site. Pour les autoriser : touche le cadenas à côté de
		l'adresse, puis « Notifications » → Autoriser.
	</p>
{:else if push === 'off'}
	<div class="push-row">
		<label>
			Vers
			<select bind:value={pushHour}>
				{#each Array.from({ length: 16 }, (_, i) => i + 6) as h (h)}
					<option value={h}>{h} h</option>
				{/each}
			</select>
		</label>
		<button type="button" class="add-button" disabled={pushBusy} onclick={() => pushAction(() => subscribe(pushHour), 'Rappels activés sur ce téléphone.')}>
			<Icon name="bell" size={18} /> Recevoir les rappels
		</button>
	</div>
{:else if push === 'on'}
	<p><strong>Activés sur ce téléphone.</strong></p>
	<div class="push-row">
		<label>
			Vers
			<select bind:value={pushHour} onchange={() => pushAction(() => changeHour(pushHour), `Rappel déplacé à ${pushHour} h.`)}>
				{#each Array.from({ length: 16 }, (_, i) => i + 6) as h (h)}
					<option value={h}>{h} h</option>
				{/each}
			</select>
		</label>
		<button type="button" class="secondary" disabled={pushBusy} onclick={() => pushAction(sendTest, 'Essai envoyé : la notification arrive dans quelques secondes.')}>
			Essayer
		</button>
		<button type="button" class="secondary" disabled={pushBusy} onclick={() => pushAction(unsubscribe, 'Rappels désactivés sur ce téléphone.')}>
			Désactiver
		</button>
	</div>
{/if}

<h2>Aide</h2>
<p>Le « ? » en haut de chaque page explique ses boutons.</p>
{#if gardenId}
	<button
		type="button"
		class="secondary"
		onclick={() => {
			setTourSeen(false); // la visite repart au prochain affichage du plan
			goto(resolve('/jardins/[id]', { id: gardenId }));
		}}>Revoir la visite</button
	>
{/if}

<h2>Installer l'appli</h2>
{#if install.installed}
	<p>L'appli est installée sur cet appareil.</p>
{:else if install.prompt}
	<p>Une icône sur l'écran d'accueil, et l'appli s'ouvre en plein écran, sans barre de navigateur.</p>
	<button type="button" class="add-button" onclick={askInstall}>
		<Icon name="download" size={18} /> Installer sur l'écran d'accueil
	</button>
{:else}
	<!-- Firefox et Safari ne proposent pas de bouton : on dit où trouver le menu -->
	<p>Pour avoir l'appli sur l'écran d'accueil, en plein écran :</p>
	<ul class="install-steps">
		<li><strong>Firefox (Android)</strong> : menu ⋮ → « Ajouter à l'écran d'accueil » (ou « Installer »).</li>
		<li><strong>Chrome (Android)</strong> : menu ⋮ → « Installer l'application ».</li>
		<li><strong>iPhone (Safari)</strong> : bouton Partager → « Sur l'écran d'accueil ».</li>
	</ul>
{/if}

<h2>Sauvegarde</h2>
<p>
	Télécharge toutes tes données (jardins, plantations, journal, récoltes…) et tes photos dans un
	fichier zip, à garder en lieu sûr. Pense à le faire de temps en temps.
</p>
<button type="button" class="add-button" onclick={handleZipExport} disabled={exportBusy}>
	<Icon name="download" size={18} /> Télécharger données et photos (zip)
</button>
{#if zipProgress}<p class="progress" role="status">{zipProgress}</p>{/if}
<p>
	<button type="button" class="link-button" onclick={handleExport} disabled={exportBusy}>
		Seulement les données, sans les photos (fichier JSON, léger)
	</button>
</p>

<h2>Apparence</h2>
<!--
	Trois boutons radio présentés en bulles : un seul choix à la fois.
	« Automatique » suit le réglage du téléphone ou de l'ordinateur.
-->
<div class="pills" role="radiogroup" aria-label="Thème">
	{#each themeChoices as choice (choice.value)}
		<label class="pill" class:active={theme.choice === choice.value}>
			<input
				type="radio"
				name="theme"
				class="sr-only"
				value={choice.value}
				checked={theme.choice === choice.value}
				onchange={() => setTheme(choice.value)}
			/>
			{choice.label}
		</label>
	{/each}
</div>

<h2>Compte</h2>
<p class="account"><Icon name="user" /> {session.user?.email}</p>
<button type="button" class="secondary" onclick={handleSignOut}>Se déconnecter</button>

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.push-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.6rem;
	}
	.hint {
		color: var(--muted);
	}
	.install-steps {
		padding-left: 1.2rem;
	}
	.install-steps li {
		margin: 0.3rem 0;
	}
	/* Un bouton qui a l'air d'un lien : pour le choix secondaire */
	.link-button {
		background: none;
		border: none;
		padding: 0.5rem 0;
		color: var(--accent);
		text-decoration: underline;
		font: inherit;
		cursor: pointer;
	}
	.progress {
		color: var(--muted);
	}
	.account {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--muted);
	}
</style>
