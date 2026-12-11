import { useState } from 'react';
import { Appearance, Pressable, ScrollView, Text as RNText, View, useColorScheme } from 'react-native';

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
	const scheme = useColorScheme();
	const theme = useTheme();

	const override = Appearance.getColorScheme() !== scheme ? scheme : null;
	const label = override ? scheme : 'auto';

	const cycleTheme = () => {
		const current = Appearance.getColorScheme();
		if (current === 'dark') Appearance.setColorScheme('light');
		else if (current === 'light') Appearance.setColorScheme('dark');
		else Appearance.setColorScheme(null);
	};

	return (
		<FuselageHost title='Component Catalog' onBack={onBack}>
			<View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center' }}>
				{tabs.map(([t, l]) => (
					<Pressable key={t} onPress={() => setTab(t)}>
						<RNText
							style={{
								fontSize: 15,
								fontWeight: tab === t ? '700' : '400',
								color: tab === t ? theme.button.backgroundPrimaryDefault : theme.font.secondaryInfo,
							}}
						>
							{l}
						</RNText>
					</Pressable>
				))}
				<View style={{ flex: 1 }} />
				<Pressable
					onPress={cycleTheme}
					style={{
						backgroundColor: theme.surface.neutral,
						borderRadius: 4,
						paddingHorizontal: 8,
						paddingVertical: 4,
					}}
				>
					<RNText style={{ fontSize: 13, color: theme.font.default }}>{label}</RNText>
				</Pressable>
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
