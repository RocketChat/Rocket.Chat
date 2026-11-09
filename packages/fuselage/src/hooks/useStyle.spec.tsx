import { attachRules, css } from '@rocket.chat/css-in-js';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useStyle } from './useStyle.js';
import { OwnerDocument } from '../contexts/index.js';

jest.mock('@rocket.chat/css-in-js', () => ({
	...jest.requireActual('@rocket.chat/css-in-js'),
	attachRules: jest.fn(() => () => undefined),
}));

const red = css`
	color: red;
`;

describe('useStyle', () => {
	beforeEach(() => {
		jest.mocked(attachRules).mockClear();
	});

	it('attaches the rules to the document', () => {
		const { result } = renderHook(() => useStyle(red));

		expect(result.current).toMatch(/\S/);
		expect(attachRules).toHaveBeenCalledTimes(1);
	});

	// React Native has no document, so the context default is undefined there.
	it('keeps the class name and attaches nothing without a document', () => {
		const wrapper = ({ children }: { children: ReactNode }) => (
			<OwnerDocument.Provider value={{ document: undefined as unknown as Document }}>{children}</OwnerDocument.Provider>
		);
		const { result } = renderHook(() => useStyle(red), { wrapper });

		expect(result.current).toMatch(/\S/);
		expect(attachRules).not.toHaveBeenCalled();
	});
});
