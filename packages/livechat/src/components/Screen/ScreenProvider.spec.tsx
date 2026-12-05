import { createContext, render } from 'preact';
import { useContext } from 'preact/hooks';
import { act } from 'preact/test-utils';

import { ScreenContext, ScreenProvider } from './ScreenProvider';
import { StoreContext } from '../../store';

jest.mock('../../store', () => ({ StoreContext: createContext({}) }));
jest.mock('../../helpers/isActiveSession', () => ({ isActiveSession: jest.fn() }));
jest.mock('../../lib/main', () => ({ loadConfig: jest.fn() }));
jest.mock('../../lib/parentCall', () => ({ parentCall: jest.fn() }));
jest.mock('../../lib/room', () => ({ loadMessages: jest.fn() }));
jest.mock('../../lib/triggers', () => ({ __esModule: true, default: {} }));

const originalUrl = window.location.href;
let root: HTMLElement;

beforeEach(() => {
	root = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
	render(null, root);
	root.remove();
	window.history.replaceState(null, '', originalUrl);
});

const ScreenStatus = () => {
	const { windowed, minimized } = useContext(ScreenContext);
	if (windowed) {
		return <div>popout</div>;
	}
	return <div>{minimized ? 'minimized' : 'open'}</div>;
};

describe('screen popout mode', () => {
	it.each([
		['?mode=popout', true],
		['?mode=%70opout', true],
		['?mode=embedded', false],
		['?mode', false],
		['?mode=popout&mode=popout', false],
		['', false],
	])('renders the screen for %s', (search, poppedOut) => {
		window.history.replaceState(null, '', `${window.location.pathname}${search}`);
		const dispatch = jest.fn();
		const store = { config: {}, iframe: {}, alerts: [], dispatch };

		act(() => {
			render(
				<StoreContext.Provider value={store as never}>
					<ScreenProvider>
						<ScreenStatus />
					</ScreenProvider>
				</StoreContext.Provider>,
				root,
			);
		});

		expect(root.textContent).toBe(poppedOut ? 'popout' : 'minimized');
		expect(dispatch.mock.calls).toEqual(poppedOut ? [[{ minimized: false, undocked: true }]] : []);
	});
});
