import { pickPositionStyle } from './pickPositionStyle.js';

describe('pickPositionStyle', () => {
	it('keeps where the popup sits, whether it shows and its width', () => {
		expect(pickPositionStyle({ position: 'fixed', top: 4, left: 8, zIndex: 9, visibility: 'hidden', width: 120 })).toEqual({
			position: 'fixed',
			top: 4,
			left: 8,
			zIndex: 9,
			visibility: 'hidden',
			width: 120,
		});
	});

	it('drops any other key', () => {
		expect(pickPositionStyle({ color: 'red', top: 1 } as never)).toEqual({ top: 1 });
	});

	it('is empty without a style', () => {
		expect(pickPositionStyle(undefined)).toEqual({});
	});
});
