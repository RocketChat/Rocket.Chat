import type { FileAttachmentProps } from '@rocket.chat/core-typings';

import { getNaturalAspectRatio, getTileAspectRatio } from './getTileAspectRatio';

const image = (width?: number, height?: number): FileAttachmentProps => ({
	type: 'file',
	title: 'photo.png',
	image_url: '/photo.png',
	image_type: 'image/png',
	...(width && height && { image_dimensions: { width, height } }),
});

const video: FileAttachmentProps = { type: 'file', title: 'clip.mp4', video_url: '/clip.mp4', video_type: 'video/mp4' };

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
