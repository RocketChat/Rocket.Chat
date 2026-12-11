import { useState } from 'react';
import { Pressable, ScrollView, Text as RNText, View } from 'react-native';

import { FuselageHost } from './FuselageHost';
import { Content } from './GalleryContent';
import { FormsContent } from './GalleryForms';
import { MarkdownContent } from './GalleryMarkdown';
import { UiKitContent } from './GalleryUiKit';
import { useTheme } from './chat/theme';

type Tab = 'fuselage' | 'forms' | 'markdown' | 'uikit';

const tabs = [
	['fuselage', 'Fuselage'],
	['forms', 'Forms'],
	['markdown', 'Markdown'],
	['uikit', 'UiKit'],
] as const;

export function Gallery({ onBack }: { onBack?: () => void }) {
	const [tab, setTab] = useState<Tab>('fuselage');
	const theme = useTheme();

	return (
		<FuselageHost title='Component Catalog' onBack={onBack}>
			<View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingBottom: 8 }}>
				{tabs.map(([t, label]) => (
					<Pressable key={t} onPress={() => setTab(t)}>
						<RNText
							style={{
								fontSize: 15,
								fontWeight: tab === t ? '700' : '400',
								color: tab === t ? theme.button.backgroundPrimaryDefault : theme.font.secondaryInfo,
							}}
						>
							{label}
						</RNText>
					</Pressable>
				))}
			</View>
			<ScrollView style={{ flex: 1 }} contentInsetAdjustmentBehavior='never'>
				{tab === 'fuselage' && <Content />}
				{tab === 'forms' && <FormsContent />}
				{tab === 'markdown' && <MarkdownContent />}
				{tab === 'uikit' && <UiKitContent />}
			</ScrollView>
		</FuselageHost>
	);
}
