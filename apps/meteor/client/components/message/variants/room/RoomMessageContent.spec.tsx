import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { downloadMatrixMedia } from '../../../../lib/e2ee/matrix/MatrixClient';
import type { MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import ThreadMessageContent from '../thread/ThreadMessageContent';
import RoomMessageContent from './RoomMessageContent';

jest.mock('../../../../lib/e2ee/matrix/MatrixClient', () => ({ downloadMatrixMedia: jest.fn() }));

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

const wrapper = mockAppRoot().build();
const download = jest.mocked(downloadMatrixMedia);
const createUrl = jest.fn(() => 'blob:local');
const revokeUrl = jest.fn();
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
	URL.createObjectURL = createUrl;
	URL.revokeObjectURL = revokeUrl;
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
	expect(screen.queryByTestId('matrix-media')).not.toBeInTheDocument();
	expect(screen.queryByText('private caption')).not.toBeInTheDocument();
	rerender(<ThreadMessageContent message={reply} />);
	expect(screen.getByTestId('matrix-media')).toHaveTextContent('private caption');
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByTestId('matrix-media-download')).toHaveAttribute('download', media.filename);
});

it('opens an image only on request, shows the filename once and revokes its local download on unmount', async () => {
	download.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
	const { container, unmount } = render(content(), { wrapper });
	expect(screen.getByTestId('matrix-media')).toHaveTextContent(media.filename);
	expect(screen.getAllByText(media.filename)).toHaveLength(1);
	expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
	expect(screen.queryByRole('link', { hidden: true })).not.toBeInTheDocument();
	expect(download).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button'));
	const link = await screen.findByTestId('matrix-media-download');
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
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByTestId('matrix-media-download')).toHaveAttribute('download', audio.filename);
	const player = screen.getByLabelText(audio.filename);
	expect(player).toBeInstanceOf(HTMLAudioElement);
	expect(player).toHaveAccessibleDescription(audio.body);
	expect(player).toHaveAttribute('src', 'blob:local');
	expect(player).toHaveAttribute('controls');
	expect(player).not.toHaveAttribute('autoplay');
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
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_open_failed');
	expect(screen.queryByLabelText(video.filename)).not.toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByRole('link')).toHaveAttribute('download', video.filename);
	const player = screen.getByLabelText(video.filename);
	expect(player).toBeInstanceOf(HTMLVideoElement);
	expect(player).toHaveAccessibleDescription(video.body);
	expect(player).toHaveAttribute('src', 'blob:local');
	expect(player).toHaveAttribute('controls');
	expect(player).not.toHaveAttribute('poster');
	expect(player).not.toHaveAttribute('autoplay');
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
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByRole('link')).toHaveAttribute('download', file.filename);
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
	expect(screen.getByTestId('matrix-media')).toHaveTextContent(media.filename);
});

it.each<[NonNullable<MatrixMessage['matrixError']>, string]>([
	['before-reset', 'Federation_Matrix_Key_before_reset'],
	['not-backed-up', 'Federation_Matrix_Key_not_backed_up'],
])('explains %s in a thread without offering restore and clears the warning after decryption', (matrixError, label) => {
	const reply = { ...message, tmid: 'root', matrixError };
	const { rerender } = render(<ThreadMessageContent message={{ ...reply, e2e: 'pending' }} />, { wrapper });
	expect(screen.getByText(label)).toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-media')).not.toBeInTheDocument();
	rerender(<ThreadMessageContent message={reply} />);
	expect(screen.queryByText(label)).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-media')).toHaveTextContent(media.filename);
});

it('does not expose media on pending, native E2EE or unencrypted messages', () => {
	const { rerender } = render(content({ e2e: 'pending' }), { wrapper });
	expect(screen.getByText('Encrypted_message')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-media')).not.toBeInTheDocument();
	rerender(content({ content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } }));
	expect(screen.queryByTestId('matrix-media')).not.toBeInTheDocument();
	rerender(content({ t: undefined }));
	expect(screen.queryByTestId('matrix-media')).not.toBeInTheDocument();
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
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_open_failed');
	expect(container.innerHTML).not.toContain(media.file.url);
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:local');
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('removes a broken preview, retries on the file and gives guidance after a second failure', async () => {
	download.mockResolvedValueOnce(new Blob(['bad'], { type: 'image/png' })).mockRejectedValueOnce(new Error(media.file.url));
	const { container, unmount } = render(content(), { wrapper });
	await userEvent.click(screen.getByRole('button'));
	fireEvent.error(await screen.findByRole('img'));
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('Federation_Matrix_Media_retry_failed');
	expect(container.innerHTML).not.toContain(media.file.url);
	expect(screen.getByText(media.filename)).toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(download).toHaveBeenCalledTimes(2);
	unmount();
	expect(revokeUrl).toHaveBeenCalledTimes(1);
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
	expect(await screen.findByRole('link')).toHaveAttribute('download', filename);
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
	await userEvent.click(screen.getByRole('button'));
	expect(screen.getByRole('button')).toBeDisabled();
	rerender(content({ _id: 'replacement' }));
	await act(async () => pending.resolve(blob));
	expect(createUrl).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button'));
	expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:local');
	rerender(content({ _id: 'replacement', matrixMedia: { ...media, filename: 'other.png' } }));
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(revokeUrl).toHaveBeenCalledWith('blob:local');
});
