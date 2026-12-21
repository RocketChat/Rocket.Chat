import { renderHook } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import { useKeepMountedMessages } from './useKeepMountedMessages';

const embed = () => createFakeMessage({ urls: [{ url: 'https://www.loom.com/share/1', meta: { oembedHtml: '<iframe></iframe>' } }] });

const linkPreview = () => createFakeMessage({ urls: [{ url: 'https://rocket.chat', meta: { pageTitle: 'Rocket.Chat' } }] });

const file = () => createFakeMessage({ files: [{ _id: 'file-id', name: 'audio.mp3', type: 'audio/mpeg', size: 1, format: 'mp3' }] });

const text = () => createFakeMessage();

it('should keep only the five most recent messages with embedded players mounted', () => {
	const messages = [embed(), embed(), text(), embed(), embed(), embed(), text(), embed(), embed()];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 1));

	expect(result.current).toEqual([4, 5, 6, 8, 9]);
});

it('should keep every message with files or a plain link preview mounted', () => {
	const messages = [file(), linkPreview(), embed(), embed(), embed(), embed(), embed(), embed()];

	const { result } = renderHook(() => useKeepMountedMessages(messages, 0));

	expect(result.current).toEqual([0, 1, 3, 4, 5, 6, 7]);
});
