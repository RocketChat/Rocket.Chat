import { isLocalFileUrl } from './isLocalFileUrl';

it.each([
	['blob:https://chat.example/1b2c', true],
	['/file-upload/id/photo.png', false],
	['/file-decrypt/file-upload/id/photo.png?key=blob:', false],
	['https://cdn.example/photo.png', false],
])('%s → %s', (url, expected) => {
	expect(isLocalFileUrl(url)).toBe(expected);
});
