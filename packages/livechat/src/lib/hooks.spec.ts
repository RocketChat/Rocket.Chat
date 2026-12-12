import { store } from '../store';
import Hooks from './hooks';

jest.mock('../api', () => ({ Livechat: {} }));
jest.mock('./main', () => ({ loadConfig: jest.fn(), updateBusinessUnit: jest.fn() }));
jest.mock('./triggers', () => ({ __esModule: true, default: { init: jest.fn() } }));
jest.mock('./customFields', () => ({ __esModule: true, default: {} }));
jest.mock('./room', () => ({ loadMessages: jest.fn() }));

const syncStateFromAnotherWindow = async (state: Record<string, unknown>) => {
	const iframe = document.createElement('iframe');
	document.body.appendChild(iframe);

	window.dispatchEvent(
		new MessageEvent('message', {
			data: { src: 'rocketchat', fn: 'syncState', args: [state] },
			source: iframe.contentWindow,
		}),
	);

	const { promise: settled, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, 0);
	await settled;

	iframe.remove();
};

describe('syncState message', () => {
	beforeEach(() => {
		store.setState({ modal: null, minimized: true });
		Hooks.init();
	});

	afterEach(() => {
		Hooks.reset();
	});

	it('applies the state sent by another window', async () => {
		await syncStateFromAnotherWindow({ minimized: false });

		expect(store.state.minimized).toBe(false);
	});

	it('leaves the modal out of the synced state', async () => {
		await syncStateFromAnotherWindow({ modal: { type: 'div' }, minimized: false });

		expect(store.state.modal).toBeNull();
		expect(store.state.minimized).toBe(false);
	});
});
