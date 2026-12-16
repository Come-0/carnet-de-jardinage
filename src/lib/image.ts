// Préparer une photo avant de l'envoyer : la réduire et la compresser.
// Une photo de téléphone pèse souvent 3 à 8 Mo ; réduite à 1600 pixels de côté
// et compressée en JPEG, elle tombe autour de 200 à 400 ko, ce qui ménage les
// 1 Go de stockage gratuit et la 4G au jardin.

export async function compressImage(file: File, maxSide = 1600, quality = 0.8): Promise<Blob> {
	// Décode l'image ; 'from-image' respecte l'orientation enregistrée par le téléphone
	// (sinon une photo prise en portrait pourrait apparaître couchée).
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

	// Facteur de réduction : jamais d'agrandissement (Math.min avec 1)
	const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
	const width = Math.round(bitmap.width * scale);
	const height = Math.round(bitmap.height * scale);

	// On redessine l'image, plus petite, sur un « canvas » (une zone de dessin en mémoire)
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error("Impossible de préparer la photo sur cet appareil.");
	context.drawImage(bitmap, 0, 0, width, height);
	bitmap.close(); // libère la mémoire de l'image d'origine

	// toBlob fonctionne avec une « fonction de rappel » (appelée quand c'est prêt).
	// On l'enveloppe dans une Promise pour pouvoir écrire `await compressImage(…)`.
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('La compression de la photo a échoué.'))),
			'image/jpeg',
			quality
		);
	});
}
