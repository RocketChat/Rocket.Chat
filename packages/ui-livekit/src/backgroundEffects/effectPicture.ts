const PICTURE_TIMEOUT_MS = 10_000;

const pictures = new Map<string, Promise<string>>();

const copyPicture = async (url: string): Promise<string> => {
	const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(PICTURE_TIMEOUT_MS) });
	if (!response.ok) {
		throw new Error(`The background picture answered ${response.status}`);
	}
	const blob = await response.blob();
	(await createImageBitmap(blob)).close();
	return URL.createObjectURL(blob);
};

/** A copy of the picture that is known to decode and loads again for the rest of the page, whatever becomes of `url`. */
export const effectPicture = (url: string): Promise<string> => {
	let picture = pictures.get(url);
	if (!picture) {
		picture = copyPicture(url);
		pictures.set(url, picture);
		picture.catch(() => pictures.delete(url));
	}
	return picture;
};
