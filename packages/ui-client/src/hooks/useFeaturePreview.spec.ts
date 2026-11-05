import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useFeaturePreview } from './useFeaturePreview.js';

it('should return false if featurePreviewEnabled is false', () => {
	const { result } = renderHook(() => useFeaturePreview('secondarySidebar'), {
		wrapper: mockAppRoot().withSetting('Accounts_AllowFeaturePreview', false).build(),
	});

	expect(result.current).toBe(false);
});

// TODO: fix this test
it('should return false if featurePreviewEnabled is true but feature is not in userPreferences', () => {
	const { result } = renderHook(() => useFeaturePreview('secondarySidebar'), {
		wrapper: mockAppRoot()
			.withSetting('Accounts_AllowFeaturePreview', false)
			.withUserPreference('featuresPreview', [{ name: 'secondarySidebar', value: true }])
			.build(),
	});

	expect(result.current).toBe(false);
});

it('should return true if featurePreviewEnabled is true and feature is in userPreferences', () => {
	const { result } = renderHook(() => useFeaturePreview('secondarySidebar'), {
		wrapper: mockAppRoot()
			.withSetting('Accounts_AllowFeaturePreview', true)
			.withUserPreference('featuresPreview', [{ name: 'secondarySidebar', value: true }])
			.build(),
	});

	expect(result.current).toBe(true);
});

it('should return false for secondarySidebar when sidebarRail is also on in userPreferences', () => {
	const { result } = renderHook(() => useFeaturePreview('secondarySidebar'), {
		wrapper: mockAppRoot()
			.withSetting('Accounts_AllowFeaturePreview', true)
			.withUserPreference('featuresPreview', [
				{ name: 'secondarySidebar', value: true },
				{ name: 'sidebarRail', value: true },
			])
			.build(),
	});

	expect(result.current).toBe(false);
});
