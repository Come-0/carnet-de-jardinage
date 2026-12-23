<!--
	Petites icônes dessinées en SVG, sans bibliothèque à installer.
	Chaque icône est une liste de tracés dans un carré de 24 × 24 : `stroke`
	(le trait) prend la couleur du texte autour (currentColor), donc l'icône
	devient verte dans un lien vert, blanche sur un bouton plein, etc.

	Utilisation : <Icon name="plant" />  ou  <Icon name="camera" size={28} />
-->
<script lang="ts">
	// Le dessin de chaque icône : du code SVG écrit par nous (jamais du texte
	// tapé par quelqu'un), qu'on peut donc insérer tel quel avec {@html}.
	const shapes = {
		plant: '<path d="M12 21v-9"/><path d="M12 12c0-4.4 3-7 8-7 0 4.4-3 7-8 7z"/><path d="M12 14c0-3.3-2.2-5-6-5 0 3.3 2.2 5 6 5z"/>',
		journal: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12 8h4M12 12h4"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		seed: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 9h14"/><ellipse cx="10" cy="14" rx="1.4" ry="2"/><ellipse cx="14.5" cy="15.5" rx="1.4" ry="2"/>',
		more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
		pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
		camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
		basket: '<path d="M3 10h18l-2 10H5z"/><path d="M7 10l4-6M17 10l-4-6"/>',
		trowel: '<path d="M13 11l7-7"/><path d="M9 7l8 8-4 4a5.7 5.7 0 0 1-8-8z"/>',
		book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12"/>',
		settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
		map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
		list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
		check: '<path d="M4 12l5 5L20 6"/>',
		close: '<path d="M6 6l12 12M18 6 6 18"/>',
		download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
		user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6 8-6s7 1.5 8 6"/>',
		garden: '<path d="M3 21h18"/><path d="M6 21v-6M10 21v-9M14 21v-6M18 21v-9"/><path d="M10 12c0-2 1.2-3.5 3.5-3.5"/>',
		chevron: '<path d="M9 6l6 6-6 6"/>',
		back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
		calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
		help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7"/><path d="M12 17h.01"/>',
		bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
		thermometer: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>'
	};

	// `keyof typeof shapes` : seulement les noms qui existent ci-dessus
	// (TypeScript refuse <Icon name="pomme" />)
	type Props = { name: keyof typeof shapes; size?: number };
	let { name, size = 22 }: Props = $props();
</script>

<!-- aria-hidden : l'icône décore, le texte à côté (ou aria-label) dit ce que c'est -->
<svg
	class="icon"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{@html shapes[name]}
</svg>

<style>
	.icon {
		flex-shrink: 0; /* ne s'écrase pas dans une ligne trop étroite */
	}
	/* Les petits ronds (les trois points) sont pleins */
	.icon :global(circle[r='1.3']),
	.icon :global(circle[r='1']) {
		fill: currentColor;
	}
</style>
