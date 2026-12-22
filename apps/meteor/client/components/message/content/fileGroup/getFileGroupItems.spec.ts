import type { IMessage, MessageAttachment } from '@rocket.chat/core-typings';

import { getFileGroupItems } from './getFileGroupItems';

const message = (_id: string, attachments: MessageAttachment[]): IMessage => ({
	_id,
	rid: 'room',
	msg: '',
	ts: new Date('2026-01-10T10:00:00.000Z'),
	_updatedAt: new Date('2026-01-10T10:00:00.000Z'),
	u: { _id: 'alice', username: 'alice' },
	attachments,
});

const image = { type: 'file', title: 'photo.png', image_url: '/photo.png', image_type: 'image/png' } as const;
const video = { type: 'file', title: 'clip.mp4', video_url: '/clip.mp4', video_type: 'video/mp4' } as const;
const audio = { type: 'file', title: 'voice.mp3', audio_url: '/voice.mp3', audio_type: 'audio/mpeg' } as const;
const document = { type: 'file', title: 'report.pdf', title_link: '/report.pdf', format: 'PDF' } as const;

it('should show images as an album, keep players for audio and video, and list the other files, each in the order sent', () => {
	const { images, players, documents } = getFileGroupItems(
		[message('a', [document]), message('b', [image]), message('c', [audio]), message('d', [video])],
		'album',
	);

	expect(images.map(({ message, attachment }) => [message._id, attachment.title])).toEqual([['b', 'photo.png']]);
	expect(players.map(({ message, attachment }) => [message._id, attachment.title])).toEqual([
		['c', 'voice.mp3'],
		['d', 'clip.mp4'],
	]);
	expect(documents.map(({ message, attachment }) => [message._id, attachment.title])).toEqual([['a', 'report.pdf']]);
});

it('should tell apart two files of the same message', () => {
	const { images } = getFileGroupItems([message('a', [image, { ...image, title: 'second.png' }])], 'album');

	expect(images.map(({ attachmentIndex }) => attachmentIndex)).toEqual([0, 1]);
});

it('should skip attachments that are not files', () => {
	const { images, players, documents } = getFileGroupItems(
		[message('a', [{ text: 'quoted', message_link: 'https://open.rocket.chat/x' }, image])],
		'album',
	);

	expect(images).toHaveLength(1);
	expect(players).toHaveLength(0);
	expect(documents).toHaveLength(0);
});

it('should list the images of a group of files with its documents, in the order sent', () => {
	const { images, documents } = getFileGroupItems([message('a', [document]), message('b', [image]), message('c', [document])], 'files');

	expect(images).toHaveLength(0);
	expect(documents.map(({ message }) => message._id)).toEqual(['a', 'b', 'c']);
});
