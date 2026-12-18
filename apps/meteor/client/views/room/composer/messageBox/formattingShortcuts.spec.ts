import type { ComposerAPI } from '../../../../lib/chats/ChatAPI';
import type { FormattingButton } from '../../../../lib/messageBoxFormatting';
import { handleFormattingShortcut } from './messageBoxHelpers';

const buttons: FormattingButton[] = [
	{ label: 'Bold', icon: 'bold', command: 'b', pattern: '*{{text}}*' },
	{ label: 'Italic', icon: 'italic', command: 'i', pattern: '_{{text}}_' },
];

const originalPlatform = navigator.platform;

afterEach(() => {
	Object.defineProperty(navigator, 'platform', { value: originalPlatform, configurable: true });
});

describe.each(['Win32', 'MacIntel'])('formatting shortcuts on %s', (platform) => {
	const modifier = platform === 'MacIntel' ? { metaKey: true } : { ctrlKey: true };
	const wrapSelection = jest.fn();
	const composer = { wrapSelection } as unknown as ComposerAPI;

	beforeEach(() => {
		Object.defineProperty(navigator, 'platform', { value: platform, configurable: true });
		wrapSelection.mockClear();
	});

	it.each([
		['b', 'KeyB', '*{{text}}*'],
		['B', 'KeyB', '*{{text}}*'],
		['i', 'KeyI', '_{{text}}_'],
		['и', 'KeyB', '*{{text}}*'],
		['ш', 'KeyI', '_{{text}}_'],
		['β', 'KeyB', '*{{text}}*'],
		['נ', 'KeyB', '*{{text}}*'],
		['لا', 'KeyB', '*{{text}}*'],
	])('formats key %s at %s once', (key, code, pattern) => {
		const event = new KeyboardEvent('keydown', { key, code, ...modifier, cancelable: true });

		expect(handleFormattingShortcut(event, buttons, composer, true)).toBe(true);
		expect(wrapSelection).toHaveBeenCalledTimes(1);
		expect(wrapSelection).toHaveBeenCalledWith(pattern);
		expect(event.defaultPrevented).toBe(true);
	});

	it('preserves character bindings when a Latin layout moves the letters', () => {
		const event = new KeyboardEvent('keydown', { key: 'b', code: 'KeyI', ...modifier });

		expect(handleFormattingShortcut(event, buttons, composer)).toBe(true);
		expect(wrapSelection).toHaveBeenCalledWith('*{{text}}*');
	});

	it.each([
		{ key: 'x', code: 'KeyB' },
		{ key: 'é', code: 'KeyB' },
		{ key: ';', code: 'KeyB' },
		{ key: 'Dead', code: 'KeyB' },
		{ key: 'и', code: 'KeyX' },
		{ key: 'и', code: '' },
		{ key: 'и', code: 'KeyB', altKey: true },
		{ key: 'b', code: 'KeyB', altKey: true },
		{ key: 'b', code: 'KeyB', isComposing: true },
	])('ignores an unrelated key, AltGr, or composition: %j', (init) => {
		const event = new KeyboardEvent('keydown', { ...modifier, ...init, cancelable: true });

		expect(handleFormattingShortcut(event, buttons, composer, true)).toBe(false);
		expect(wrapSelection).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
	});

	it('requires the platform modifier', () => {
		const event = new KeyboardEvent('keydown', { key: 'и', code: 'KeyB' });

		expect(handleFormattingShortcut(event, buttons, composer)).toBe(false);
		expect(wrapSelection).not.toHaveBeenCalled();
	});

	it('ignores the other platform modifier', () => {
		const event = new KeyboardEvent('keydown', {
			key: 'и',
			code: 'KeyB',
			ctrlKey: platform === 'MacIntel',
			metaKey: platform !== 'MacIntel',
		});

		expect(handleFormattingShortcut(event, buttons, composer)).toBe(false);
		expect(wrapSelection).not.toHaveBeenCalled();
	});

	it('leaves default prevention to the plain-text caller', () => {
		const event = new KeyboardEvent('keydown', { key: 'и', code: 'KeyB', ...modifier, cancelable: true });

		expect(handleFormattingShortcut(event, buttons, composer)).toBe(true);
		expect(wrapSelection).toHaveBeenCalledTimes(1);
		expect(event.defaultPrevented).toBe(false);
	});
});
