import type { ReactNode } from 'react';
import { Modal as RNModal, Pressable, ScrollView, Text, View } from 'react-native';
import nameToCharacterMapping from '@rocket.chat/icons';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import typographyTokens from '@rocket.chat/fuselage-tokens/dist/typography.json';
import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';

export type ModalProps = {
	open?: boolean;
	onClose?: () => void;
	children?: ReactNode;
};

const font = fontTokens.light;
const stroke = strokeTokens.light;
const surface = surfaceTokens.light;
const { h4 } = typographyTokens.fontScale;
const { radius } = borderTokens;

function Modal({ open = true, onClose, children }: ModalProps) {
	return (
		<RNModal visible={open} transparent animationType='fade' onRequestClose={onClose}>
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: surface.overlay }}>
				<View
					role='dialog'
					aria-modal
					style={{
						width: '100%',
						maxWidth: 480,
						maxHeight: '90%',
						borderRadius: radius.medium,
						backgroundColor: surface.light,
						overflow: 'hidden',
					}}
				>
					{children}
				</View>
			</View>
		</RNModal>
	);
}

function ModalHeader({ children }: { children?: ReactNode }) {
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				paddingHorizontal: 24,
				paddingVertical: 16,
				borderBottomWidth: 1,
				borderBottomColor: stroke.extraLight,
			}}
		>
			{children}
		</View>
	);
}

function ModalContent({ children }: { children?: ReactNode }) {
	return <ScrollView contentContainerStyle={{ padding: 24 }}>{children}</ScrollView>;
}

function ModalFooter({ children }: { children?: ReactNode }) {
	return (
		<View
			style={{
				flexDirection: 'row',
				justifyContent: 'flex-end',
				gap: 8,
				paddingHorizontal: 24,
				paddingVertical: 16,
				borderTopWidth: 1,
				borderTopColor: stroke.extraLight,
			}}
		>
			{children}
		</View>
	);
}

function ModalTitle({ children }: { children?: ReactNode }) {
	return (
		<Text
			role='heading'
			style={{
				flex: 1,
				fontSize: h4.fontSize,
				lineHeight: h4.lineHeight,
				fontWeight: '700',
				color: font.titlesLabels,
			}}
		>
			{children}
		</Text>
	);
}

function ModalClose({ onPress }: { onPress?: () => void }) {
	return (
		<Pressable role='button' aria-label='Close' onPress={onPress} hitSlop={8}>
			<Text style={{ fontFamily: 'RocketChat', fontSize: 20, color: font.hint }}>{nameToCharacterMapping.cross}</Text>
		</Pressable>
	);
}

function ModalHero({ children }: { children?: ReactNode }) {
	return <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 24 }}>{children}</View>;
}

export default Object.assign(Modal, {
	Header: ModalHeader,
	Content: ModalContent,
	Footer: ModalFooter,
	Title: ModalTitle,
	Close: ModalClose,
	Hero: ModalHero,
	Backdrop: View,
});
