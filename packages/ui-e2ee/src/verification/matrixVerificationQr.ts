import jsQR from 'jsqr';

const QUIET_ZONE = 4;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_SCAN_SIDE = 1536;

export const drawMatrixQr = (canvas: HTMLCanvasElement, pixels: Uint8ClampedArray) => {
	const side = Math.sqrt(pixels.length);
	const modules = side + 2 * QUIET_ZONE;
	const scale = Math.max(1, Math.floor(256 / modules));
	canvas.width = modules * scale;
	canvas.height = canvas.width;
	const context = canvas.getContext('2d');
	if (!context) {
		throw new Error('Matrix QR canvas unavailable');
	}

	context.fillStyle = 'white';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.fillStyle = 'black';
	for (let i = 0; i < pixels.length; i++) {
		if (pixels[i]) {
			context.fillRect(((i % side) + QUIET_ZONE) * scale, (Math.floor(i / side) + QUIET_ZONE) * scale, scale, scale);
		}
	}
};

export const readMatrixQr = async (file: Blob): Promise<Uint8ClampedArray> => {
	if (file.size > MAX_IMAGE_BYTES) {
		throw new Error('Matrix QR image too large');
	}

	const image = await createImageBitmap(file);
	try {
		const scale = Math.min(1, MAX_SCAN_SIDE / Math.max(image.width, image.height));
		const width = Math.round(image.width * scale);
		const height = Math.round(image.height * scale);
		const context = new OffscreenCanvas(width, height).getContext('2d');
		if (!context) {
			throw new Error('Matrix QR scanner unavailable');
		}

		context.drawImage(image, 0, 0, width, height);
		const result = jsQR(context.getImageData(0, 0, width, height).data, width, height);
		if (!result) {
			throw new Error('No QR code in image');
		}
		return new Uint8ClampedArray(result.binaryData);
	} finally {
		image.close();
	}
};
