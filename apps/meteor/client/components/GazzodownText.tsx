import { useContext, memo } from 'react';

import type { GazzodownTextContentProps } from './GazzodownTextContent';
import GazzodownTextContent from './GazzodownTextContent';
import MarkupPreferencesProvider, { MarkupPreferencesContext } from './MarkupPreferencesProvider';

export type GazzodownTextProps = GazzodownTextContentProps;

const GazzodownText = ({ mentions, channels, searchText, children }: GazzodownTextProps) => {
	const hasPreferences = useContext(MarkupPreferencesContext) !== undefined;

	if (hasPreferences) {
		return (
			<GazzodownTextContent mentions={mentions} channels={channels} searchText={searchText}>
				{children}
			</GazzodownTextContent>
		);
	}

	return (
		<MarkupPreferencesProvider>
			<GazzodownTextContent mentions={mentions} channels={channels} searchText={searchText}>
				{children}
			</GazzodownTextContent>
		</MarkupPreferencesProvider>
	);
};

export default memo(GazzodownText);
