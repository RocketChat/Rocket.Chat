import { drawerParts } from './Drawer.native';

jest.mock(
	'react-native',
	() => ({ BackHandler: {}, I18nManager: { isRTL: false }, Pressable: 'RNPressable', StyleSheet: { absoluteFill: {} } }),
	{ virtual: true },
);

const parts = (overrides: Partial<Parameters<typeof drawerParts>[0]>) =>
	drawerParts({ open: true, type: 'overlay', position: 'start', width: 280, rtl: false, ...overrides });

describe('drawerParts', () => {
	it('keeps an open drawer in place, modal as an overlay', () => {
		expect(parts({})).toEqual({ x: 0, marginStart: 0, marginEnd: 0, opacity: 1, modal: true, hidden: false });
	});

	it('moves a closed overlay out by its width, past its own edge', () => {
		expect(parts({ open: false }).x).toBe(-280);
		expect(parts({ open: false, position: 'end' }).x).toBe(280);
	});

	it('turns the move of an overlay in a right-to-left layout, where its start edge is on the right', () => {
		expect(parts({ open: false, rtl: true }).x).toBe(280);
		expect(parts({ open: false, rtl: true, position: 'end' }).x).toBe(-280);
	});

	it('gives back the room of a closed inline drawer with a margin on its own edge, which follows the direction itself', () => {
		expect(parts({ open: false, type: 'inline' })).toMatchObject({ x: 0, marginStart: -280, marginEnd: 0, modal: false });
		expect(parts({ open: false, type: 'inline', position: 'end' })).toMatchObject({ x: 0, marginStart: 0, marginEnd: -280 });
		expect(parts({ open: false, type: 'inline', rtl: true })).toMatchObject({ x: 0, marginStart: -280 });
	});

	it('is never modal inline', () => {
		expect(parts({ type: 'inline' }).modal).toBe(false);
	});

	it('hides a closed drawer from assistive technologies', () => {
		expect(parts({ open: false }).hidden).toBe(true);
	});

	it('keeps a closed drawer transparent until it is measured, as it has nowhere to move yet', () => {
		expect(parts({ open: false, width: 0 }).opacity).toBe(0);
		expect(parts({ open: true, width: 0 }).opacity).toBe(1);
	});
});
