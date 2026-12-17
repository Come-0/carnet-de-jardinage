<!--
	Ancienne adresse du plan (…/plan). Le plan est maintenant la page d'accueil
	du jardin : on y renvoie, pour qu'un ancien favori fonctionne encore.
	replaceState : l'ancienne adresse ne reste pas dans l'historique.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	$effect(() => {
		goto(resolve('/jardins/[id]', { id: params.id }), { replaceState: true });
	});
</script>
