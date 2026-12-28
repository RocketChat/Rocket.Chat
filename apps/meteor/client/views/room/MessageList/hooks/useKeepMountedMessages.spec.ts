import { isThreadMessage } from '@rocket.chat/core-typings';
import { renderHook } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import { useKeepMountedMessages } from './useKeepMountedMessages';

const embed = () =>
	createFakeMessage({ urls: [{ url: 'https://www.loom.com/share/1', meta: { oembedHtml: '<iframe></iframe>', oembedType: 'video' } }] });

const card = () =>
	createFakeMessage({ urls: [{ url: 'https://rocket.chat/blog', meta: { oembedHtml: '<iframe></iframe>', ogType: 'article' } }] });

const linkPreview = () => createFakeMessage({ urls: [{ url: 'https://rocket.chat', meta: { pageTitle: 'Rocket.Chat' } }] });

const file = () => createFakeMessage({ files: [{ _id: 'file-id', name: 'audio.mp3', type: 'audio/mpeg', size: 1, format: 'mp3' }] });

const text = () => createFakeMessage();

it('should keep only the five most recent messages with embedded players mounted', () => {
	const messages = [embed(), embed(), text(), embed(), embed(), embed(), text(), embed(), embed()];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 1));

	expect(result.current).toEqual([4, 5, 6, 8, 9]);
});

it('should not count an embed that renders as a plain card as a player', () => {
	const messages = [card(), embed(), embed(), embed(), embed(), embed(), card()];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 0));

	expect(result.current).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

it('should not count a message that the list shows as text only as a player', () => {
	const messages = [embed(), ...Array.from({ length: 5 }, () => ({ ...embed(), tmid: 'thread-id' }))];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 0, isThreadMessage));

	expect(result.current).toEqual([0, 1, 2, 3, 4, 5]);
});

it('should keep every message with files or a plain link preview mounted', () => {
	const messages = [file(), linkPreview(), embed(), embed(), embed(), embed(), embed(), embed()];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 0));

	expect(result.current).toEqual([0, 1, 3, 4, 5, 6, 7]);
});
