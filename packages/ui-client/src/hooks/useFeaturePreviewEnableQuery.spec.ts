import { renderHook } from '@testing-library/react';

import { useFeaturePreviewEnableQuery } from './useFeaturePreviewEnableQuery.js';
import { enabledDefaultFeatures } from './useFeaturePreviewList.js';

it('should not change the features it receives', () => {
	const features = enabledDefaultFeatures.map((feature) => ({ ...feature, value: feature.name === 'sidebarRail' || feature.value }));
	const snapshot = features.map((feature) => ({ ...feature }));

	renderHook(() => useFeaturePreviewEnableQuery(features));

	expect(features).toEqual(snapshot);
});
