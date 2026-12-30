import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { isLinePrefixButton, katexButton } from '../../../../../lib/messageBoxFormatting';
import { useFormattingButtons } from './useFormattingButtons';

it('should offer the list buttons', () => {
	const { result } = renderHook(() => useFormattingButtons(), { wrapper: mockAppRoot().build() });

	expect(result.current.filter(isLinePrefixButton)).toHaveLength(2);
});

it('should offer KaTeX only while it is enabled', () => {
	const { result: enabled } = renderHook(() => useFormattingButtons(), {
		wrapper: mockAppRoot().withSetting('Katex_Enabled', true).build(),
	});
	const { result: disabled } = renderHook(() => useFormattingButtons(), {
		wrapper: mockAppRoot().withSetting('Katex_Enabled', false).build(),
	});

	expect(enabled.current).toContain(katexButton);
	expect(disabled.current).not.toContain(katexButton);
});
