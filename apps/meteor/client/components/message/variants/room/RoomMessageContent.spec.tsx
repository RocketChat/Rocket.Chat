import type { IMessage } from '@rocket.chat/core-typings';
import { downloadMatrixMedia } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { AttachmentContext } from '@rocket.chat/ui-contexts';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { isLocalFileUrl } from '../../../../lib/utils/isLocalFileUrl';
import ThreadMessageContent from '../thread/ThreadMessageContent';
import RoomMessageContent from './RoomMessageContent';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({ downloadMatrixMedia: jest.fn() }));

const media = {
	msgtype: 'm.image',
	body: 'photo.png',
	filename: 'photo.png',
	info: { mimetype: 'image/png', size: 3 },
	file: {
		url: 'mxc://host/id',
		v: 'v2',
		key: { alg: 'A256CTR', kty: 'oct', ext: true, key_ops: ['encrypt', 'decrypt'], k: 'A'.repeat(43) },
		iv: 'A'.repeat(22),
		hashes: { sha256: 'A'.repeat(43) },
	},
};

const message = {
	_id: 'photo',
	rid: 'room',
	u: { _id: 'user', username: 'user' },
	ts: new Date(0),
	_updatedAt: new Date(0),
	t: 'e2e',
	e2e: 'done',
	content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
	msg: media.filename,
	md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: media.filename }] }],
	matrixMedia: media,
} satisfies IMessage & { matrixMedia: unknown };

const content = (overrides: Partial<IMessage> & { matrixMedia?: unknown } = {}) => (
	<RoomMessageContent message={{ ...message, ...overrides }} unread={false} mention={false} all={false} />
);

// Images open by themselves unless the person turned that off.
const withAutoLoad = (autoLoadEmbedMedias: boolean) =>
	mockAppRoot()
		.wrap((children) => (
			<AttachmentContext.Provider
				value={{
					getURL: (url) => (isLocalFileUrl(url) ? url : `https://chat.example${url}`),
					dimensions: { width: 368, height: 368 },
					collapsedByDefault: false,
					autoLoadEmbedMedias,
				}}
			>
				{children}
			</AttachmentContext.Provider>
		))
		.build();

const wrapper = withAutoLoad(false);
const openButton = () => screen.getByRole('button', { name: 'Open' });
const queryFile = () => screen.queryByRole('button', { name: 'Open' });
// oxlint-disable-next-line testing-library/no-node-access -- audio, video and source elements have no role to query them by
const queryMedia = (selector: 'audio' | 'video' | 'video > source') => document.querySelector(selector);
const findDownload = () => screen.findByTitle('Download');
const download = jest.mocked(downloadMatrixMedia);
const createUrl = jest.fn(() => 'blob:local');
const revokeUrl = jest.fn();
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
	URL.createObjectURL = createUrl;
	URL.revokeObjectURL = revokeUrl;
	globalThis.createImageBitmap = jest.fn().mockResolvedValue({ width: 640, height: 320, close: jest.fn() });
});

afterEach(() => {
	URL.createObjectURL = originalCreate;
	URL.revokeObjectURL = originalRevoke;
	jest.clearAllMocks();
	download.mockReset();
});

it('offers encrypted media in a thread only after the key arrives', async () => {
	download.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
	const reply = { ...message, tmid: 'root', msg: 'private caption' };
	const { rerender } = render(<ThreadMessageContent message={{ ...reply, e2e: 'pending' }} />, { wrapper });
	expect(queryFile()).not.toBeInTheDocument();
	expect(screen.queryByText('private caption')).not.toBeInTheDocument();
	rerender(<ThreadMessageContent message={reply} />);
	expect(screen.getByText('private caption')).toBeVisible();
	await userEvent.click(openButton());
	expect(await findDownload()).toHaveAttribute('download', media.filename);
});

it('opens an image only on request, shows the filename once and revokes its local download on unmount', async () => {
	download.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
	const { container, unmount } = render(content(), { wrapper });
	expect(screen.getAllByText(media.filename)).toHaveLength(1);
	expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
	expect(screen.queryByRole('link', { hidden: true })).not.toBeInTheDocument();
	expect(download).not.toHaveBeenCalled();
	await userEvent.click(openButton());
	const link = await findDownload();
	expect(download).toHaveBeenCalledWith(message.rid, expect.objectContaining({ filename: media.filename }));
	expect(link).toHaveAttribute('href', 'blob:local');
	expect(link).toHaveAttribute('download', media.filename);
	expect(screen.getByRole('img', { name: media.filename })).toHaveAttribute('src', 'blob:local');
	expect(container.innerHTML).not.toContain(media.file.url);
	expect(container.innerHTML).not.toContain(media.file.key.k);
	unmount();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
});

it('plays a voice clip locally without autoplay, retaining its caption', async () => {
	const audio = {
		...media,
		'msgtype': 'm.audio',
		'filename': 'note.wav',
		'body': 'Meeting notes',
		'info': { mimetype: 'audio/wav', size: 3 },
		'org.matrix.msc3245.voice': {},
	};
	download.mockResolvedValue(new Blob(['wav'], { type: 'audio/wav' }));
	render(content({ matrixMedia: audio, msg: audio.body }), { wrapper });
	expect(screen.getByText(audio.body)).toBeInTheDocument();
	await userEvent.click(openButton());
	expect(await findDownload()).toHaveAttribute('download', audio.filename);
	const player = queryMedia('audio');
	expect(player).toHaveAttribute('src', 'blob:local');
	expect(player).not.toHaveAttribute('autoplay');
	expect(screen.getByText(audio.body)).toBeInTheDocument();
});

it('only plays verified WebM video on demand and never fetches a poster', async () => {
	const video = {
		...media,
		msgtype: 'm.video',
		filename: 'meeting.webm',
		body: 'Town hall',
		info: { mimetype: 'video/webm', size: 3, thumbnail_file: media.file },
	};
	download.mockRejectedValueOnce(new Error('integrity failure')).mockResolvedValueOnce(new Blob(['vid'], { type: 'video/webm' }));
	const { unmount } = render(content({ matrixMedia: video, msg: video.body }), { wrapper });
	expect(download).not.toHaveBeenCalled();
	await userEvent.click(openButton());
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_open_failed');
	expect(queryMedia('video')).not.toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await findDownload()).toHaveAttribute('download', video.filename);
	const player = queryMedia('video');
	expect(queryMedia('video > source')).toHaveAttribute('src', 'blob:local');
	expect(screen.getAllByRole('button', { name: 'Play' })[0]).toBeVisible();
	expect(player).not.toHaveAttribute('poster');
	expect(player).not.toHaveAttribute('autoplay');
	expect(screen.getByText(video.body)).toBeInTheDocument();
	unmount();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
});

it.each([
	['doc.html', 'text/html'],
	['diagram.png', 'image/png'],
	['interview.mp4', 'audio/mp4'],
])('offers only a binary download for m.file %s', async (filename, mimetype) => {
	const file = { ...media, msgtype: 'm.file', body: filename, filename, info: { mimetype, size: 3 } };
	download.mockResolvedValue(new Blob(['doc'], { type: mimetype }));
	const { container } = render(content({ matrixMedia: file, msg: file.filename }), { wrapper });
	await userEvent.click(openButton());
	expect(await findDownload()).toHaveAttribute('download', file.filename);
	expect(createUrl).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/octet-stream', size: 3 }));
	expect(container.innerHTML).not.toMatch(/<(img|audio|video|object|iframe|embed)\b/i);
});

it.each([
	['delayed', 'Federation_Matrix_Key_delayed'],
	['denied', 'Federation_Matrix_Key_denied'],
	['unavailable', 'Federation_Matrix_Key_unavailable'],
	['unverified', 'Federation_Matrix_Key_unverified'],
	['blocked', 'Federation_Matrix_Key_blocked'],
	['history', 'Federation_Matrix_Key_history'],
	['before-reset', 'Federation_Matrix_Key_before_reset'],
	['not-backed-up', 'Federation_Matrix_Key_not_backed_up'],
	['identity', 'Federation_Matrix_Identity_changed_read'],
	['unsigned', 'Federation_Matrix_Device_unsigned'],
	['recovery', 'Federation_Matrix_Key_recovery'],
	['failed', 'Federation_Matrix_Decrypt_failed'],
	['media', 'Federation_Matrix_Media_unsupported'],
	['server text', 'Encrypted_message'],
])('shows only safe Matrix guidance for %s until the key arrives', (matrixError, label) => {
	const pending = { ...message, matrixMedia: undefined, e2e: 'pending' as const, matrixError, msg: 'server text' };
	const { container, rerender } = render(content(pending), { wrapper });
	expect(screen.getByText(label)).toBeInTheDocument();
	expect(container.innerHTML).not.toContain('server text');
	expect(container.innerHTML).not.toContain(media.filename);
	rerender(content());
	expect(screen.queryByText(label)).not.toBeInTheDocument();
	expect(screen.getByText(media.filename)).toBeVisible();
});

it.each<[NonNullable<MatrixMessage['matrixError']>, string]>([
	['before-reset', 'Federation_Matrix_Key_before_reset'],
	['not-backed-up', 'Federation_Matrix_Key_not_backed_up'],
])('explains %s in a thread without offering restore and clears the warning after decryption', (matrixError, label) => {
	const reply = { ...message, tmid: 'root', matrixError };
	const { rerender } = render(<ThreadMessageContent message={{ ...reply, e2e: 'pending' }} />, { wrapper });
	expect(screen.getByText(label)).toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(queryFile()).not.toBeInTheDocument();
	rerender(<ThreadMessageContent message={reply} />);
	expect(screen.queryByText(label)).not.toBeInTheDocument();
	expect(screen.getByText(media.filename)).toBeVisible();
});

it('does not expose media on pending, native E2EE or unencrypted messages', () => {
	const { rerender } = render(content({ e2e: 'pending' }), { wrapper });
	expect(screen.getByText('Encrypted_message')).toBeInTheDocument();
	expect(queryFile()).not.toBeInTheDocument();
	rerender(content({ content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } }));
	expect(queryFile()).not.toBeInTheDocument();
	rerender(content({ t: undefined }));
	expect(queryFile()).not.toBeInTheDocument();
	expect(download).not.toHaveBeenCalled();
});

it.each([
	['plaintext media', { ...media, file: { ...media.file, url: 'https://example.test/clear' } }],
	['a plaintext thumbnail', { ...media, info: { ...media.info, thumbnail_url: 'https://example.test/clear' } }],
	['active image content', { ...media, info: { ...media.info, mimetype: 'image/svg+xml' } }],
	['unsupported video', { ...media, msgtype: 'm.video', info: { ...media.info, mimetype: 'video/mp4' } }],
	['unsupported video file', { ...media, msgtype: 'm.file', filename: 'movie.mp4', info: { ...media.info, mimetype: 'video/mp4' } }],
	['disguised video', { ...media, msgtype: 'm.file', filename: 'clip.mov', info: { ...media.info, mimetype: 'application/octet-stream' } }],
])('rejects %s without displaying fallback content or a download action', (_description, invalid) => {
	const { container } = render(
		content({ matrixMedia: invalid, attachments: [{ title: 'fallback', image_url: 'https://example.test/clear' }] }),
		{ wrapper },
	);
	expect(screen.getByText('Federation_Matrix_Media_unsupported')).toBeInTheDocument();
	expect(screen.queryByText(media.filename)).not.toBeInTheDocument();
	expect(container.innerHTML).not.toMatch(/<(button|a|img|audio|video)\b/i);
	expect(container.innerHTML).not.toContain('https://example.test/clear');
	expect(screen.queryByText('fallback')).not.toBeInTheDocument();
	expect(download).not.toHaveBeenCalled();
});

it('keeps failure details private and allows a second attempt', async () => {
	download.mockRejectedValueOnce(new Error(media.file.url)).mockResolvedValueOnce(new Blob(['png'], { type: 'image/png' }));
	const { container } = render(content(), { wrapper });
	await userEvent.click(openButton());
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_open_failed');
	expect(container.innerHTML).not.toContain(media.file.url);
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:local');
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('opens an image by itself when the person loads images automatically', async () => {
	download.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
	render(content({ msg: 'private caption' }), { wrapper: withAutoLoad(true) });
	const image = await screen.findByRole('img', { name: media.filename });
	expect(image).toHaveAttribute('src', 'blob:local');
	expect(image).toHaveAttribute('width', '368');
	expect(image).toHaveAttribute('height', '184');
	expect(screen.getByText('private caption')).toBeVisible();
	expect(download).toHaveBeenCalledTimes(1);
});

it.each([
	['m.audio', 'note.wav', 'audio/wav'],
	['m.video', 'meeting.webm', 'video/webm'],
	['m.file', 'notes.pdf', 'application/pdf'],
])('waits for a request to open %s even then', (msgtype, filename, mimetype) => {
	render(content({ msg: filename, matrixMedia: { ...media, msgtype, body: filename, filename, info: { mimetype, size: 3 } } }), {
		wrapper: withAutoLoad(true),
	});
	expect(openButton()).toBeEnabled();
	expect(download).not.toHaveBeenCalled();
});

it.each([
	['the room', (fields: object) => content(fields)],
	['a room, for an unreadable message', (fields: object) => content({ ...fields, e2e: 'pending', matrixMedia: undefined })],
	['a thread', (fields: object) => <ThreadMessageContent message={{ ...message, tmid: 'root', ...fields }} />],
])('shows reactions in %s but no field the encryption does not protect', (_, element) => {
	render(
		element({
			reactions: { ':smile:': { usernames: ['user'] } },
			attachments: [{ title: 'server attachment', text: 'server attachment' }],
			urls: [{ url: 'https://example.test/server', meta: { pageTitle: 'server page' } }],
			actionLinks: [{ method_id: 'server', i18nLabel: 'server action' }],
			alias: 'server alias',
			mentions: [{ _id: 'server', username: 'server' }],
			unreadable: 'server text',
		}),
		{ wrapper },
	);
	expect(screen.getByRole('button', { name: /React_with/ })).toBeInTheDocument();
	expect(screen.queryByText(/server/)).not.toBeInTheDocument();
});

it('ignores a deferred file named by the server in an ordinary message', async () => {
	const attachments = [{ type: 'file', title: 'x', deferred: null }] as unknown as IMessage['attachments'];
	render(content({ t: undefined, content: undefined, matrixMedia: undefined, attachments }), { wrapper });
	expect(queryFile()).not.toBeInTheDocument();
	expect(download).not.toHaveBeenCalled();
});

it('keeps Retry on the same PDF through message refreshes and never exposes a failed download', async () => {
	const filename = 'notes.pdf';
	const pdf = { ...media, msgtype: 'm.file', filename, body: filename, info: { mimetype: 'application/pdf', size: 3 } };
	const attachment = () => content({ msg: filename, matrixMedia: { ...pdf, file: { ...pdf.file } } });
	const retry = Promise.withResolvers<Blob>();
	download
		.mockRejectedValueOnce(new Error(media.file.url))
		.mockReturnValueOnce(retry.promise)
		.mockResolvedValueOnce(new Blob(['pdf']));
	const { container, rerender } = render(attachment(), { wrapper });
	await userEvent.click(screen.getByRole('button', { name: 'Open' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_open_failed');
	rerender(attachment());
	const button = screen.getByRole('button', { name: 'Retry' });
	expect(button).toHaveAccessibleDescription(/Federation_Matrix_Media_open_failed/);
	await userEvent.click(button);
	rerender(attachment());
	expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	await act(async () => retry.reject(new Error(media.file.key.k)));
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_retry_failed');
	expect(screen.getByText(filename)).toBeVisible();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(createUrl).not.toHaveBeenCalled();
	expect(container.innerHTML).not.toContain(media.file.key.k);
	expect(container.innerHTML).not.toContain(media.file.url);
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await findDownload()).toHaveAttribute('download', filename);
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	expect(download).toHaveBeenCalledTimes(3);
});

it('does not reuse a verified preview when the file key changes or the earlier attachment returns', async () => {
	download.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
	const { rerender } = render(content(), { wrapper });
	await userEvent.click(screen.getByRole('button', { name: 'Open' }));
	expect(await screen.findByRole('img')).toBeVisible();
	const changed = { ...media, file: { ...media.file, key: { ...media.file.key, k: `${'B'.repeat(42)}A` } } };
	rerender(content({ matrixMedia: changed }));
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Open' })).toBeEnabled();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
	rerender(content());
	expect(screen.getByRole('button', { name: 'Open' })).toBeEnabled();
	expect(download).toHaveBeenCalledTimes(1);
});

it('discards late results and releases previews when a message changes', async () => {
	const pending = Promise.withResolvers<Blob>();
	const blob = new Blob(['png'], { type: 'image/png' });
	download.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(blob);
	const { rerender } = render(content(), { wrapper });
	await userEvent.click(openButton());
	expect(screen.getByRole('button')).toBeDisabled();
	rerender(content({ _id: 'replacement' }));
	await act(async () => pending.resolve(blob));
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(openButton());
	expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:local');
	rerender(content({ _id: 'replacement', matrixMedia: { ...media, filename: 'other.png' } }));
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
});

it('offers a picture the browser cannot decode as a download', async () => {
	jest.mocked(globalThis.createImageBitmap).mockRejectedValueOnce(new Error('broken'));
	download.mockResolvedValue(new Blob(['bad'], { type: 'image/png' }));
	render(content(), { wrapper });
	await userEvent.click(openButton());
	expect(await findDownload()).toHaveAttribute('download', media.filename);
	expect(screen.queryByRole('img', { name: media.filename })).not.toBeInTheDocument();
});
