import { renderHook } from '@testing-library/react';

import { useFeaturePreviewEnableQuery } from './useFeaturePreviewEnableQuery';
import { enabledDefaultFeatures } from './useFeaturePreviewList';

it('should not change the features it receives', () => {
	const features = enabledDefaultFeatures.map((feature) => ({ ...feature }));
	const snapshot = features.map((feature) => ({ ...feature }));

	renderHook(() => useFeaturePreviewEnableQuery(features));

	expect(features).toEqual(snapshot);
});
