import type { FileAttachmentProps } from '@rocket.chat/core-typings';

import { getJustifiedRows, getNaturalAspectRatio, getTileAspectRatio } from './getJustifiedRows';

const options = { width: 480, targetHeight: 240, gap: 4 };

const image = (width?: number, height?: number): FileAttachmentProps => ({
	type: 'file',
	title: 'photo.png',
	image_url: '/photo.png',
	image_type: 'image/png',
	...(width && height && { image_dimensions: { width, height } }),
});

const video: FileAttachmentProps = { type: 'file', title: 'clip.mp4', video_url: '/clip.mp4', video_type: 'video/mp4' };

describe('getJustifiedRows', () => {
	it('should put a single tile on its own row', () => {
		expect(getJustifiedRows([0.6], options)).toEqual([1]);
	});

	it('should keep two tiles side by side rather than alone on two rows', () => {
		expect(getJustifiedRows([1, 1], options)).toEqual([2]);
		expect(getJustifiedRows([2.5, 0.5], options)).toEqual([2]);
	});

	it('should lay four squares out as two rows of two', () => {
		expect(getJustifiedRows([1, 1, 1, 1], options)).toEqual([2, 2]);
	});

	it('should give a wide image a row of fewer tiles than tall ones get', () => {
		expect(getJustifiedRows([0.5, 0.5, 0.5, 2.5, 1.5], options)).toEqual([3, 2]);
	});

	it('should let a panorama take a row of its own when pairing it would squash the others', () => {
		expect(getJustifiedRows([2.5, 1.5, 0.5, 0.5], options)).toEqual([1, 3]);
	});

	it('should never put more than three tiles on a row', () => {
		const rows = getJustifiedRows(
			Array.from({ length: 10 }, () => 0.5),
			options,
		);

		expect(Math.max(...rows)).toBeLessThanOrEqual(3);
		expect(rows.reduce((sum, size) => sum + size, 0)).toBe(10);
	});

	it('should avoid leaving a tile alone on a row', () => {
		const rows = getJustifiedRows([1, 1, 1, 1, 1], options);

		expect(rows).not.toContain(1);
		expect(rows.reduce((sum, size) => sum + size, 0)).toBe(5);
	});

	it('should have no rows for no tiles', () => {
		expect(getJustifiedRows([], options)).toEqual([]);
	});
});

describe('getNaturalAspectRatio', () => {
	it('should take the shape of the image as sent', () => {
		expect(getNaturalAspectRatio(image(4000, 1000))).toBe(4);
	});

	it('should fall back to a square when the size of the image was not stored', () => {
		expect(getNaturalAspectRatio(image())).toBe(1);
	});

	it('should take videos as 16:9', () => {
		expect(getNaturalAspectRatio(video)).toBeCloseTo(16 / 9);
	});
});

describe('getTileAspectRatio', () => {
	it('should keep the shape of an ordinary image', () => {
		expect(getTileAspectRatio(image(1200, 800))).toBe(1.5);
	});

	it('should hold panoramas and tall screenshots within bounds', () => {
		expect(getTileAspectRatio(image(4000, 1000))).toBe(2.5);
		expect(getTileAspectRatio(image(400, 2000))).toBe(0.5);
	});
});
