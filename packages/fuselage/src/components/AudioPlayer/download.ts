/** Downloads a file from another origin, which a link's `download` attribute does not do. */
export function forceDownload(ownerDocument: Document, url: string, fileName?: string) {
	const xhr = new XMLHttpRequest();
	xhr.open('GET', url, true);
	xhr.responseType = 'blob';
	xhr.onload = function () {
		const urlCreator = window.URL || window.webkitURL;
		const imageUrl = urlCreator.createObjectURL(this.response);
		const tag = ownerDocument.createElement('a');
		tag.href = imageUrl;
		if (fileName) {
			tag.download = fileName;
		}
		ownerDocument.body.appendChild(tag);
		tag.click();
		ownerDocument.body.removeChild(tag);
	};
	xhr.send();
}

/** Reads the duration of a file whose metadata says it is infinite, as recordings streamed by some browsers are. */
export const getDurationForInfinityDurationAudioFile = (src: string, callback: (duration: number) => void) => {
	const audioElement = new Audio();
	audioElement.src = src;

	audioElement.addEventListener('loadedmetadata', () => {
		const { duration } = audioElement;
		if (duration === Infinity) {
			audioElement.currentTime = 1e101;
			return;
		}

		return callback(duration);
	});

	audioElement.addEventListener('durationchange', () => {
		if (audioElement.duration === Infinity) {
			return;
		}
		callback(audioElement.duration);
		audioElement.remove();
	});
};
