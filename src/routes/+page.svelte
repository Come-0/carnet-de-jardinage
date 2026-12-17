<!--
	Accueil. Il n'y a plus de page d'accueil à proprement parler : l'appli
	s'ouvre directement sur le plan du jardin en cours (le dernier ouvert).
	On ne reste ici que s'il n'existe encore aucun jardin : on propose alors
	de créer le premier.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { myGardens, currentGardenId } from '#lib/gardens.svelte.ts';
	import NewGardenForm from '#lib/components/NewGardenForm.svelte';

	// Dès que la liste des jardins est arrivée : s'il y a un jardin, on y va.
	// replaceState : la page d'accueil ne reste pas dans l'historique, le bouton
	// « retour » du téléphone ne ramène donc pas ici.
	$effect(() => {
		const id = currentGardenId();
		if (myGardens.loaded && id) goto(resolve('/jardins/[id]', { id }), { replaceState: true });
	});
</script>

{#if myGardens.loaded && myGardens.list.length === 0}
	<h1>Carnet de Jardinage</h1>
	<p>Bienvenue ! Pour commencer, crée ton jardin : tu dessineras ensuite son plan.</p>
	<NewGardenForm />
{:else}
	<p>Chargement…</p>
{/if}
