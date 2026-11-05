import { useMemo } from 'react';

import type { FeaturePreviewProps } from './useFeaturePreviewList.js';

export const disableBlockedFeaturePreviews = (features: FeaturePreviewProps[]): FeaturePreviewProps[] =>
	features.map((item) => {
		if (!item.enableQuery) {
			return item;
		}
		const { name, value } = item.enableQuery;
		if (features.find((feature) => feature.name === name)?.value === value) {
			const { disabled: _disabled, ...unblocked } = item;
			return unblocked;
		}
		return { ...item, disabled: true, value: false };
	});

const groupFeaturePreview = (features: FeaturePreviewProps[]) =>
	Object.entries(
		features.reduce(
			(result, currentValue) => {
				(result[currentValue.group] = result[currentValue.group] || []).push(currentValue);
				return result;
			},
			{} as Record<FeaturePreviewProps['group'], FeaturePreviewProps[]>,
		),
	);

export const useFeaturePreviewEnableQuery = (features: FeaturePreviewProps[]) => {
	return useMemo(() => groupFeaturePreview(disableBlockedFeaturePreviews(features)), [features]);
};
