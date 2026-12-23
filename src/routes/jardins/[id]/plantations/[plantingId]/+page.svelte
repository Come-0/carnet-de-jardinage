<!--
	Fiche d'une plantation, organisée pour le terrain :
	1. en haut : le nom, où et depuis quand, la dernière photo, le menu ⋮ ;
	2. les gestes fréquents : Noter, Photo, Récolte (trois gros boutons qui
	   ouvrent leur formulaire juste en dessous) ;
	3. l'historique : notes, photos, récoltes, début et fin, mélangés par date ;
	4. repliés en bas : conditions de départ, place sur le plan, bilan.
	L'adresse …?action=noter (ou photo, recolte) ouvre directement le bon
	formulaire : c'est ce qu'utilisent le bouton « + » et le plan.
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { goto, beforeNavigate } from '$app/navigation';
	import { takePendingPhoto } from '#lib/pending-photo.ts';
	import { listTasks, nextDue, repeatText, whenText, type Task } from '#lib/data/tasks.ts';
	import { getProtection, unprotect, type Protection } from '#lib/data/protection.ts';
	import ProtectForm from '#lib/components/ProtectForm.svelte';
	import type { PageProps } from './$types';
	import {
		getPlanting,
		markAsPlanted,
		saveReview,
		updatePlantingConditions,
		deletePlanting,
		statusLabels,
		originLabels,
		type Planting,
		type PlantingOrigin
	} from '#lib/data/plantings.ts';
	import {
		listPlantableVarieties,
		isDangerous,
		toxicityLabels,
		type Variety
	} from '#lib/data/catalog.ts';
	import { listLocations, type GardenLocation } from '#lib/data/locations.ts';
	import {
		listJournal,
		addJournalEntry,
		deleteJournalEntry,
		journalKindLabels,
		type JournalEntry,
		type JournalKind
	} from '#lib/data/journal.ts';
	import { listHarvests, addHarvest, deleteHarvest, totalsByUnit, type Harvest } from '#lib/data/harvests.ts';
	import { mergeHistory, type HistoryEvent } from '#lib/data/history.ts';
	import { uploadPhoto, photoUrls } from '#lib/data/photos.ts';
	import { compressImage } from '#lib/image.ts';
	import { saveShape } from '#lib/data/plan.ts';
	import { deleteWithUndo } from '#lib/undo.svelte.ts';
	import ConfirmButton from '#lib/components/ConfirmButton.svelte';
	import PlantingPlacer from '#lib/components/PlantingPlacer.svelte';
	import HistoryList from '#lib/components/HistoryList.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import VarietyPicker from '#lib/components/VarietyPicker.svelte';
	import type { Shape } from '#lib/plan-geometry.ts';
	import { today, formatDate, formatNumber } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);
	const plantingId = $derived(params.plantingId); // le [plantingId] de l'adresse

	let planting = $state<Planting | null>(null);
	let journal = $state<JournalEntry[]>([]);
	let harvests = $state<Harvest[]>([]);
	let message = $state('');

	// Le nom de la plante : l'espèce, et la variété sauf si c'est « Commune »
	const label = $derived(
		!planting
			? ''
			: planting.variety_name === 'Commune'
				? planting.species_name
				: `${planting.species_name} ${planting.variety_name}`
	);

	// « Planter la même ailleurs » : le formulaire de nouvelle plantation, prérempli
	// comme celle-ci (voir ?copie= dans plantations/nouvelle)
	const copyHref = $derived(
		resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId }) + `?copie=${plantingId}`
	);

	let plantTasks = $state<Task[]>([]);
	// La protection contre le froid (voile, rentrée à l'abri…) : null si inconnue
	let protection = $state<Protection | null>(null);
	let protectOpen = $state(false);
	const isProtected = $derived(!!protection?.protected_until && protection.protected_until >= today());
	async function loadProtection() {
		protection = await getProtection(plantingId);
	}
	async function removeProtection() {
		try {
			await unprotect(plantingId, today());
			await Promise.all([loadProtection(), loadJournal()]);
			message = 'Protection retirée : les alertes de gel reprennent pour cette plante.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Le formulaire ouvert sous les trois gros boutons (un seul à la fois) ---
	type QuickForm = 'noter' | 'photo' | 'recolte';
	let openForm = $state<QuickForm | null>(null);

	// L'adresse peut demander un formulaire : …?action=photo.
	// $effect se relance quand l'adresse change (par exemple si l'on utilise le
	// bouton « + » alors qu'on est déjà sur cette fiche).
	$effect(() => {
		const asked = page.url.searchParams.get('action');
		if (asked === 'noter' || asked === 'photo' || asked === 'recolte') openForm = asked;
	});

	// --- L'historique : notes, récoltes, début et fin, mélangés par date ---
	const history = $derived(
		planting
			? mergeHistory(
					journal.map((entry) => ({ entry, plantingId, plantLabel: label })),
					harvests.map((harvest) => ({ harvest, plantingId, plantLabel: label })),
					[
						{
							id: planting.id,
							label,
							status: planting.status,
							planted_on: planting.planted_on,
							ended_on: planting.ended_on
						}
					]
				)
			: []
	);

	// Les totaux récoltés, unité par unité, recalculés dès que `harvests` change
	const totals = $derived(totalsByUnit(harvests));

	// Les adresses affichables des photos du journal : chemin → adresse
	let urls = $state<Record<string, string>>({});
	// La dernière photo : celle de l'entrée la plus récente qui en a une
	const latestPhoto = $derived.by(() => {
		const path = journal.find((entry) => entry.photo_path)?.photo_path;
		return path ? urls[path] : undefined;
	});

	// --- Formulaire « nouvelle entrée de journal » (Noter et Photo) ---
	let entryDate = $state(today());
	let entryKind = $state<JournalKind>('note');
	let entryBody = $state('');
	let entryBusy = $state(false);
	// La case « fichier » de la photo, cachée : on l'ouvre depuis nos propres
	// boutons. bind:this range l'élément HTML dans cette variable.
	let photoInput = $state<HTMLInputElement>();
	let photoFile = $state<File | null>(null);
	let photoPreview = $state<string | null>(null); // une adresse temporaire pour l'aperçu

	// Le bouton « Photo » : ouvre le formulaire ET l'appareil photo d'un coup.
	// photoInput.click() n'est permis que juste après un vrai toucher : c'est
	// le cas ici (on est dans le gestionnaire du clic).
	function takePhoto() {
		openForm = 'photo';
		photoInput?.click();
	}

	// Une photo vient d'être choisie : on garde le fichier et on prépare l'aperçu.
	// URL.createObjectURL fabrique une adresse locale vers le fichier ;
	// revokeObjectURL libère l'ancienne.
	function onPhotoChosen() {
		const file = photoInput?.files?.[0] ?? null;
		if (photoPreview) URL.revokeObjectURL(photoPreview);
		photoFile = file;
		photoPreview = file ? URL.createObjectURL(file) : null;
	}

	// Une photo prise depuis le plan (bouton 📷) attend peut-être cette fiche :
	// on la reprend, le formulaire s'ouvre avec son aperçu
	// ($effect : relancé si l'on passe d'une fiche à l'autre)
	$effect(() => {
		const pendingFile = takePendingPhoto(plantingId);
		if (pendingFile) {
			openForm = 'photo';
			photoFile = pendingFile;
			photoPreview = URL.createObjectURL(pendingFile);
		}
	});

	// Une photo choisie mais pas encore ajoutée au journal : on prévient avant de
	// quitter la fiche, pour ne pas la perdre par oubli
	beforeNavigate(({ cancel, type }) => {
		if (!photoFile || entryBusy) return;
		// Fermer l'onglet ou recharger (type 'leave') : cancel() suffit, le navigateur
		// pose lui-même la question. Sinon, on la pose nous-mêmes.
		if (type === 'leave') cancel();
		else if (!confirm("La photo n'est pas encore dans le journal. Quitter quand même ?")) cancel();
	});

	function clearPhoto() {
		if (photoPreview) URL.revokeObjectURL(photoPreview);
		photoFile = null;
		photoPreview = null;
		if (photoInput) photoInput.value = '';
	}

	// --- Formulaire « nouvelle récolte » ---
	let harvestDate = $state(today());
	let harvestQuantity = $state<number | null>(null);
	let harvestUnit = $state('');
	let harvestQuality = $state<number | null>(null);
	let harvestNote = $state('');
	let harvestBusy = $state(false);

	// --- Formulaire « marquer comme plantée » (pour une plantation prévue) ---
	let plantedDate = $state(today());
	let plantedBusy = $state(false);

	// --- Le menu ⋮ et les sections repliées ---
	let menuOpen = $state(false);
	let conditionsOpen = $state(false);
	let placerOpen = $state(false); // le plan ne se charge qu'à l'ouverture de sa section
	let conditionsSection = $state<HTMLElement>();

	// --- Modification des conditions de départ ---
	let editingConditions = $state(false);
	let varietyOptions = $state<Variety[]>([]); // chargées à l'ouverture du formulaire
	let locationOptions = $state<GardenLocation[]>([]);
	let condVarietyId = $state('');
	let condLocationId = $state('');
	let condDate = $state('');
	let condOrigin = $state<PlantingOrigin | null>(null);
	let condCount = $state<number | null>(null);

	// --- Formulaire du bilan ---
	let reviewStatus = $state<'finished' | 'dead'>('finished');
	let reviewEndedOn = $state(today());
	let reviewEndCause = $state('');
	let reviewRating = $state<number | null>(null);
	let reviewRedo = $state<boolean | null>(null);
	let reviewText = $state('');
	let reviewBusy = $state(false);

	async function load() {
		try {
			planting = await getPlanting(plantingId);
			fillReviewForm(planting);
			harvests = await listHarvests(plantingId);
			await loadJournal();
			// Les tâches de cette plante (sans bloquer la fiche si le script 13 manque)
			plantTasks = (await listTasks(planting.garden_id).catch(() => [])).filter(
				(task) => task.planting_id === plantingId
			);
			await loadProtection();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Charge le journal, puis les adresses de ses photos
	async function loadJournal() {
		journal = await listJournal(plantingId);
		// Les chemins des entrées qui ont une photo.
		// `.filter((path) => path !== null)` écarte les entrées sans photo.
		const paths = journal.map((entry) => entry.photo_path).filter((path) => path !== null);
		urls = await photoUrls(paths);
	}

	// Préremplit le formulaire du bilan avec ce qui est déjà enregistré,
	// pour pouvoir le corriger. Sans bilan, on part de valeurs par défaut.
	function fillReviewForm(p: Planting) {
		reviewStatus = p.status === 'dead' ? 'dead' : 'finished';
		reviewEndedOn = p.ended_on ?? today();
		reviewEndCause = p.end_cause ?? '';
		reviewRating = p.rating;
		reviewRedo = p.redo;
		reviewText = p.review ?? '';
	}

	// Enregistre la place de la plantation sur le plan, dès qu'on la change
	async function savePosition(shape: Shape | null) {
		try {
			await saveShape('plantings', plantingId, shape);
			message = 'Place sur le plan enregistrée.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Ouvre le formulaire des conditions, prérempli, et fait défiler jusqu'à lui
	async function startEditingConditions() {
		if (!planting) return;
		menuOpen = false;
		message = '';
		try {
			varietyOptions = await listPlantableVarieties();
			locationOptions = await listLocations(gardenId);
		} catch (error) {
			message = (error as Error).message;
			return;
		}
		condVarietyId = planting.variety_id;
		condLocationId = planting.location_id;
		condDate = planting.planted_on;
		condOrigin = planting.origin;
		condCount = planting.plant_count;
		editingConditions = true;
		conditionsOpen = true;
		conditionsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	async function handleSaveConditions(event: SubmitEvent) {
		event.preventDefault();
		if (!planting) return;
		message = '';
		try {
			await updatePlantingConditions(
				plantingId,
				{
					variety_id: condVarietyId,
					location_id: condLocationId,
					planted_on: condDate,
					origin: condOrigin,
					plant_count: condCount || null
				},
				condLocationId !== planting.location_id // changement d'emplacement ?
			);
			planting = await getPlanting(plantingId);
			editingConditions = false;
			message = 'Conditions modifiées.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Suppressions ---
	// Une note ou une récolte : supprimée tout de suite, avec « Annuler » pendant
	// quelques secondes (voir undo.svelte.ts). Annuler recharge la liste depuis
	// la base, où rien n'a encore été effacé.
	function handleDeleteEvent(event: HistoryEvent) {
		if (event.kind === 'journal') {
			const entry = event.entry;
			deleteWithUndo(
				'Note supprimée',
				() => (journal = journal.filter((e) => e.id !== entry.id)),
				() => deleteJournalEntry(entry),
				() => void loadJournal()
			);
		} else if (event.kind === 'harvest') {
			const harvest = event.harvest;
			deleteWithUndo(
				'Récolte supprimée',
				() => (harvests = harvests.filter((h) => h.id !== harvest.id)),
				() => deleteHarvest(harvest.id),
				() => void listHarvests(plantingId).then((list) => (harvests = list))
			);
		}
	}

	// La plantation entière : lourd et rare, donc une vraie confirmation (menu ⋮)
	async function handleDeletePlanting() {
		try {
			await deletePlanting(plantingId);
			await goto(resolve('/jardins/[id]', { id: gardenId }));
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleMarkPlanted(event: SubmitEvent) {
		event.preventDefault();
		plantedBusy = true;
		message = '';
		try {
			await markAsPlanted(plantingId, plantedDate);
			planting = await getPlanting(plantingId);
			message = 'La plantation est maintenant en place.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			plantedBusy = false;
		}
	}

	async function handleSaveReview(event: SubmitEvent) {
		event.preventDefault();
		reviewBusy = true;
		message = '';
		try {
			await saveReview(plantingId, {
				status: reviewStatus,
				ended_on: reviewEndedOn,
				end_cause: reviewEndCause || null,
				rating: reviewRating,
				redo: reviewRedo,
				review: reviewText || null
			});
			planting = await getPlanting(plantingId);
			message = 'Bilan enregistré.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			reviewBusy = false;
		}
	}

	async function handleAddHarvest(event: SubmitEvent) {
		event.preventDefault();
		harvestBusy = true;
		message = '';
		try {
			await addHarvest(plantingId, {
				harvested_on: harvestDate,
				quantity: harvestQuantity ?? null,
				unit: harvestUnit || null,
				quality: harvestQuality,
				note: harvestNote || null
			});
			harvests = await listHarvests(plantingId);
			message = 'Récolte enregistrée.';
			// On garde la date et l'unité : pratique pour noter plusieurs récoltes d'affilée
			harvestQuantity = null;
			harvestQuality = null;
			harvestNote = '';
			openForm = null;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			harvestBusy = false;
		}
	}

	async function handleAddEntry(event: SubmitEvent) {
		event.preventDefault();
		if (!entryBody.trim() && !photoFile) {
			message = 'Écris quelque chose ou ajoute une photo.';
			return;
		}
		entryBusy = true;
		message = '';
		try {
			let photoPath: string | null = null;
			if (photoFile) {
				message = 'Envoi de la photo…';
				const compressed = await compressImage(photoFile);
				photoPath = await uploadPhoto(gardenId, plantingId, compressed);
			}
			await addJournalEntry(plantingId, {
				entry_on: entryDate,
				kind: entryKind,
				body: entryBody || null,
				photo_path: photoPath
			});
			await loadJournal();
			message = 'Ajouté au journal.';
			entryKind = 'note';
			entryBody = '';
			clearPhoto();
			openForm = null;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			entryBusy = false;
		}
	}

	load();
</script>

<!--
	La case « fichier » de la photo, invisible (classe sr-only), hors des formulaires :
	elle existe toujours, donc le bouton « Photo » peut l'ouvrir à tout moment.
	accept="image/*" : le téléphone propose l'appareil photo ou la galerie.
-->
<input type="file" accept="image/*" class="sr-only" tabindex="-1" bind:this={photoInput} onchange={onPhotoChosen} />

<div class="title-row">
	<a class="back" href={resolve('/jardins/[id]', { id: gardenId })}><Icon name="back" size={18} /> Jardin</a>
	<HelpButton topic="fiche" />
</div>

{#if planting}
	<div class="head">
		<div class="title">
			<h1>{label}</h1>
			<p class="sub">
				{statusLabels[planting.status]} · {planting.location_name}<br />
				{planting.status === 'planned' ? 'prévue le' : 'depuis le'}
				{formatDate(planting.planted_on)}{planting.plant_count ? ` · ${planting.plant_count} pied(s)` : ''}
			</p>
		</div>
		{#if latestPhoto}
			<a href={latestPhoto} target="_blank" rel="noreferrer">
				<img class="thumb" src={latestPhoto} alt="Dernière photo : {label}" />
			</a>
		{/if}
		<!-- Le menu ⋮ : les actions rares, rangées à l'écart -->
		<details class="menu" bind:open={menuOpen}>
			<summary aria-label="Plus d'actions"><Icon name="more" /></summary>
			<div class="menu-list">
				<a href={resolve('/catalogue/[varietyId]', { varietyId: planting.variety_id })}>Fiche de la variété</a>
				{#if planting.variety_link}
					<a href={planting.variety_link} target="_blank" rel="noreferrer">Conseils de culture ↗</a>
				{/if}
				{#if planting.status === 'planned' || planting.status === 'active'}
					<a href={copyHref}>Planter la même ailleurs</a>
				{/if}
				<button type="button" class="secondary" onclick={startEditingConditions}>
					Modifier les conditions de départ
				</button>
				<ConfirmButton
					label="Supprimer la plantation"
					question="Supprimer la plantation, son journal, ses récoltes et ses photos ?"
					confirmLabel="Supprimer pour de bon"
					onconfirm={handleDeletePlanting}
				/>
			</div>
		</details>
	</div>

	<!-- La zone de danger de la variété, si elle est toxique ou irritante -->
	{#if isDangerous(planting.variety_toxicity)}
		<aside class="danger" role="note">
			<strong>⚠ {toxicityLabels[planting.variety_toxicity!]}</strong>
			{#if planting.variety_toxicity_notes}<p>{planting.variety_toxicity_notes}</p>{/if}
		</aside>
	{/if}

	<!-- Une plantation prévue : le geste attendu, c'est de dire qu'elle est faite -->
	{#if planting.status === 'planned'}
		<form class="planted" onsubmit={handleMarkPlanted}>
			<label>
				Plantée le
				<input type="date" bind:value={plantedDate} required />
			</label>
			<button type="submit" disabled={plantedBusy}>C'est planté !</button>
		</form>
	{/if}

	<!-- Les trois gestes de terrain. aria-pressed : le bouton dont le formulaire est ouvert -->
	<div class="quick">
		<button
			type="button"
			class="secondary"
			aria-pressed={openForm === 'noter'}
			onclick={() => (openForm = openForm === 'noter' ? null : 'noter')}
		>
			<Icon name="pencil" size={26} /> Noter
		</button>
		<button type="button" class="secondary" aria-pressed={openForm === 'photo'} onclick={takePhoto}>
			<Icon name="camera" size={26} /> Photo
		</button>
		<button
			type="button"
			class="secondary"
			aria-pressed={openForm === 'recolte'}
			onclick={() => (openForm = openForm === 'recolte' ? null : 'recolte')}
		>
			<Icon name="basket" size={26} /> Récolte
		</button>
		<!-- Planifier une tâche (engrais, arrosage…) pour cette plante -->
		<a class="secondary-link quick-link" href={resolve('/jardins/[id]/taches', { id: gardenId }) + `?plantation=${plantingId}`}>
			<Icon name="bell" size={26} /> Tâche
		</a>
	</div>

	{#if openForm === 'noter' || openForm === 'photo'}
		<form onsubmit={handleAddEntry}>
			{#if photoPreview}
				<img class="preview" src={photoPreview} alt="Aperçu de ce qui sera ajouté au journal" />
				<!--
					Le bouton d'enregistrement juste sous la photo : plus besoin de
					descendre jusqu'en bas (on oubliait d'ajouter la photo au journal).
					Le texte, le type et la date, en dessous, restent facultatifs.
				-->
				<div class="buttons">
					<button type="submit" disabled={entryBusy}>Ajouter au journal</button>
					<button type="button" class="secondary small" onclick={() => photoInput?.click()}>Changer</button>
					<button type="button" class="secondary small" onclick={clearPhoto}>Retirer</button>
				</div>
			{:else}
				<button type="button" class="secondary add-button" onclick={() => photoInput?.click()}>
					<Icon name="camera" size={18} /> {openForm === 'photo' ? 'Prendre la photo' : 'Ajouter une photo'}
				</button>
			{/if}
			<label>
				Texte
				<!-- <textarea> : une case de texte sur plusieurs lignes -->
				<textarea bind:value={entryBody} rows="3" placeholder="Ce que tu observes…"></textarea>
			</label>
			<div class="two">
				<label>
					Type
					<select bind:value={entryKind}>
						{#each Object.entries(journalKindLabels) as [code, kindLabel] (code)}
							<option value={code}>{kindLabel}</option>
						{/each}
					</select>
				</label>
				<label>
					Date
					<input type="date" bind:value={entryDate} required />
				</label>
			</div>
			<div class="buttons">
				<button type="submit" disabled={entryBusy}>Ajouter au journal</button>
				<button type="button" class="secondary" onclick={() => { clearPhoto(); openForm = null; }}>Annuler</button>
			</div>
		</form>
	{:else if openForm === 'recolte'}
		<form onsubmit={handleAddHarvest}>
			<div class="two">
				<label>
					Quantité
					<!-- step="any" autorise les décimales (1,5 kg) ; inputmode : clavier chiffré -->
					<input type="number" min="0" step="any" inputmode="decimal" bind:value={harvestQuantity} />
				</label>
				<label>
					Unité
					<input type="text" bind:value={harvestUnit} placeholder="kg, pièces, bottes…" />
				</label>
			</div>
			<div class="two">
				<label>
					Qualité
					<select bind:value={harvestQuality}>
						<option value={null}>Non notée</option>
						<option value={1}>1 – décevante</option>
						<option value={2}>2</option>
						<option value={3}>3 – correcte</option>
						<option value={4}>4</option>
						<option value={5}>5 – excellente</option>
					</select>
				</label>
				<label>
					Date
					<input type="date" bind:value={harvestDate} required />
				</label>
			</div>
			<label>
				Note
				<input type="text" bind:value={harvestNote} />
			</label>
			<div class="buttons">
				<button type="submit" disabled={harvestBusy}>Ajouter la récolte</button>
				<button type="button" class="secondary" onclick={() => (openForm = null)}>Annuler</button>
			</div>
		</form>
	{/if}

	<h2>Historique</h2>
	{#if totals.length > 0}
		<!-- Avec le nombre de pieds, on ramène aussi la récolte à un rendement par pied -->
		<p class="totals">
			Total récolté :
			{#each totals as total, i (total.unit)}
				{i > 0 ? ' · ' : ''}<strong>{formatNumber(total.total)} {total.unit}</strong>
				{#if planting.plant_count}
					({formatNumber(total.total / planting.plant_count)} {total.unit} par pied){/if}
			{/each}
		</p>
	{/if}
	<HistoryList events={history} {urls} {gardenId} ondelete={handleDeleteEvent} />

	<!-- Les tâches de cette plante (engrais, arrosages…), et un lien pour en ajouter -->
	<section class="plant-tasks">
		<h2>Tâches</h2>
		{#if plantTasks.length > 0}
			<ul>
				{#each plantTasks as task (task.id)}
					<li>
						<strong>{task.title}</strong> · {repeatText(task.every_days)}
						{#if nextDue(task)}· {whenText(nextDue(task)!, today())}{:else}· terminée{/if}
					</li>
				{/each}
			</ul>
		{/if}
		<a href={resolve('/jardins/[id]/taches', { id: gardenId }) + `?plantation=${plantingId}`}>+ Ajouter une tâche</a>

		<!-- Protégée du froid : plus d'alerte de gel pour elle jusqu'à la date indiquée -->
		{#if protection && planting.status === 'active'}
			{#if isProtected}
				<p class="protected">
					Protégée du froid : <strong>{protection.protection?.toLowerCase()}</strong>, jusqu'au
					{formatDate(protection.protected_until!)}. Pas d'alerte de gel d'ici là.
					<button type="button" class="link-like" onclick={removeProtection}>Retirer la protection</button>
				</p>
			{:else if protectOpen}
				<ProtectForm
					plants={[{ id: plantingId, place: planting.location_name }]}
					oncancel={() => (protectOpen = false)}
					onsaved={async () => {
						protectOpen = false;
						await Promise.all([loadProtection(), loadJournal()]);
						message = "Protection notée : plus d'alerte de gel pour cette plante d'ici là.";
					}}
				/>
			{:else}
				<button type="button" class="link-like" onclick={() => (protectOpen = true)}>Protéger du froid…</button>
			{/if}
		{/if}
	</section>

	<!-- Repliés : ce qu'on consulte ou corrige rarement -->
	<details class="fold" bind:open={conditionsOpen} bind:this={conditionsSection}>
		<summary>Conditions de départ</summary>
		<div class="fold-body">
			{#if editingConditions}
				<form onsubmit={handleSaveConditions}>
					<VarietyPicker varieties={varietyOptions} bind:value={condVarietyId} />
					<label>
						Emplacement
						<select bind:value={condLocationId}>
							{#each locationOptions as location (location.id)}
								<option value={location.id}>{location.name}</option>
							{/each}
						</select>
					</label>
					{#if condLocationId !== planting.location_id}
						<p class="hint">Changer d'emplacement efface la place de la plantation sur le plan.</p>
					{/if}
					<label>
						{planting.status === 'planned' ? 'Prévue le' : 'Plantée le'}
						<input type="date" bind:value={condDate} required />
					</label>
					<label>
						Origine
						<select bind:value={condOrigin}>
							<option value={null}>Non précisée</option>
							{#each Object.entries(originLabels) as [code, originLabel] (code)}
								<option value={code}>{originLabel}</option>
							{/each}
						</select>
					</label>
					<label>
						Nombre de pieds
						<input type="number" min="1" inputmode="numeric" bind:value={condCount} />
					</label>
					<div class="buttons">
						<button type="submit">Enregistrer</button>
						<button type="button" class="secondary" onclick={() => (editingConditions = false)}>Annuler</button>
					</div>
				</form>
			{:else}
				<ul>
					<li>Emplacement : {planting.location_name}</li>
					<li>
						{planting.status === 'planned' ? 'Prévue le' : 'Plantée le'}
						{formatDate(planting.planted_on)}
					</li>
					{#if planting.origin}
						<li>Origine : {originLabels[planting.origin]}</li>
					{/if}
					{#if planting.plant_count}
						<li>Nombre de pieds : {planting.plant_count}</li>
					{/if}
				</ul>
				<button type="button" class="secondary small" onclick={startEditingConditions}>Modifier</button>
			{/if}
		</div>
	</details>

	<!-- La place sur le plan, tant que la plantation est prévue ou en place -->
	{#if planting.status === 'planned' || planting.status === 'active'}
		<details class="fold" bind:open={placerOpen}>
			<summary>Sur le plan</summary>
			<div class="fold-body">
				<!--
					Le plan n'est créé qu'une fois la section ouverte : pas de chargement inutile.
					{#key …} le recrée si l'emplacement de la plantation change.
				-->
				{#if placerOpen}
					{#key planting.location_id}
						<PlantingPlacer
							{gardenId}
							{plantingId}
							locationId={planting.location_id}
							shape={null}
							{label}
							status={planting.status}
							allowLocationChange={false}
							onchange={savePosition}
						/>
					{/key}
				{/if}
				<!-- La même plante à un autre endroit, sans tout ressaisir -->
				<a class="copy-link" href={copyHref}>+ Planter la même ailleurs</a>
			</div>
		</details>
	{/if}

	<!-- Le bilan, comme la conclusion d'une manip. Pas de bilan pour une plantation prévue. -->
	{#if planting.status !== 'planned'}
		<details class="fold">
			<summary>{planting.status === 'active' ? 'Clôturer : bilan de fin' : 'Bilan'}</summary>
			<div class="fold-body">
				{#if planting.status === 'finished' || planting.status === 'dead'}
					<ul>
						{#if planting.ended_on}<li>Fin le {formatDate(planting.ended_on)}</li>{/if}
						{#if planting.end_cause}<li>Cause : {planting.end_cause}</li>{/if}
						{#if planting.rating}<li>Note : {planting.rating}/5</li>{/if}
						{#if planting.redo !== null}<li>À refaire : {planting.redo ? 'oui' : 'non'}</li>{/if}
						{#if planting.review}<li>{planting.review}</li>{/if}
					</ul>
					<h3>Modifier le bilan</h3>
				{:else}
					<p class="hint">
						Quand la plantation est terminée (arrachée en fin de saison) ou morte, note ici comment elle
						s'est passée.
					</p>
				{/if}

				<form onsubmit={handleSaveReview}>
					<label>
						Issue
						<select bind:value={reviewStatus}>
							<option value="finished">Terminée normalement</option>
							<option value="dead">Morte</option>
						</select>
					</label>
					<label>
						Fin le
						<input type="date" bind:value={reviewEndedOn} required />
					</label>
					<label>
						Cause probable
						<input type="text" bind:value={reviewEndCause} placeholder="fin de saison, gel, mildiou, limaces…" />
					</label>
					<label>
						Note
						<select bind:value={reviewRating}>
							<option value={null}>Non notée</option>
							<option value={1}>1 – échec</option>
							<option value={2}>2</option>
							<option value={3}>3 – correct</option>
							<option value={4}>4</option>
							<option value={5}>5 – excellent</option>
						</select>
					</label>
					<label>
						À refaire ?
						<select bind:value={reviewRedo}>
							<option value={null}>Je ne sais pas encore</option>
							<option value={true}>Oui</option>
							<option value={false}>Non</option>
						</select>
					</label>
					<label>
						Commentaire
						<textarea bind:value={reviewText} rows="3"></textarea>
					</label>
					<button type="submit" disabled={reviewBusy}>Enregistrer le bilan</button>
				</form>
			</div>
		</details>
	{/if}
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.protected {
		margin: 0.4rem 0;
		padding: 0.4rem 0.7rem;
		background: var(--note-bg);
		border-radius: var(--radius);
	}
	/* Un bouton qui a l'air d'un lien */
	.link-like {
		min-height: 44px;
		padding: 0.4rem 0;
		color: var(--accent);
		font-weight: 600;
		text-decoration: underline;
		background: none;
		border: none;
	}
	.plant-tasks ul {
		margin: 0 0 0.3rem;
		padding-left: 1.1rem;
	}
	.plant-tasks a {
		display: inline-block;
		padding: 0.4rem 0;
		font-weight: 600;
	}
	.copy-link {
		display: inline-block;
		margin-top: 0.6rem;
		padding: 0.5rem 0; /* une cible assez haute pour le doigt */
		font-weight: 600;
	}
	/* L'en-tête : le titre à gauche, la photo et le menu ⋮ à droite */
	.head {
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
	}
	.title {
		flex: 1;
		min-width: 0;
	}
	.title h1 {
		margin: 0.2rem 0 0.3rem;
	}
	.sub {
		margin: 0;
		color: var(--muted);
	}
	.thumb {
		display: block;
		width: 64px;
		height: 64px;
		object-fit: cover; /* remplit le carré sans déformer la photo */
		border-radius: var(--radius);
	}

	/* Le menu ⋮ : un <details> dont la liste s'ouvre par-dessus la page */
	.menu {
		position: relative;
	}
	.menu summary {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		list-style: none; /* pas de petit triangle */
		border: 1px solid var(--border);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.menu summary::-webkit-details-marker {
		display: none;
	}
	.menu-list {
		position: absolute;
		right: 0;
		top: 48px;
		z-index: 20;
		display: grid;
		gap: 0.4rem;
		width: min(17rem, 80vw);
		padding: 0.6rem;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.15);
	}
	.menu-list a {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 0.4rem;
	}

	.planted {
		grid-template-columns: 1fr auto;
		align-items: end;
	}

	/* Les trois gros boutons des gestes de terrain */
	.quick {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 0.5rem;
	}
	/* Quatre grandes cases côte à côte : Noter, Photo, Récolte, Tâche */
	.quick button,
	.quick .quick-link {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.2rem;
		min-height: 72px;
		padding: 0.5rem 0.2rem;
	}
	.quick button[aria-pressed='true'] {
		color: var(--on-accent);
		background: var(--accent-fill);
	}

	/* Deux champs côte à côte (Type et Date, Quantité et Unité) */
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.preview {
		display: block;
		max-width: 100%;
		max-height: 16rem;
		border-radius: var(--radius);
	}
	.buttons {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.totals {
		margin: 0.25rem 0;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
		margin: 0;
	}
</style>
