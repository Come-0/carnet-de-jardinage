import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Sur GitHub Pages, l'appli est servie depuis un sous-dossier (/carnet-de-jardinage).
// Le workflow de mise en ligne fournit ce chemin dans la variable BASE_PATH.
// En local, la variable n'existe pas : le chemin reste vide.
const basePath = process.env.BASE_PATH ?? '';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Fabrique l'appli en fichiers fixes ; 404.html sert de page de secours
			adapter: adapter({ fallback: '404.html' }),
			paths: {
				base: basePath as '' | `/${string}`
			}
		})
	]
});