import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text as RNText, View } from 'react-native';

import { Content } from '../GalleryContent';
import type { RoomItem } from '../api';
import { LayoutOverlay } from '../layoutDebug';
import type { Session } from '../session';
import { FuselageLogin } from './FuselageLogin';
import { FuselageProvider } from './FuselageProvider';
import { FuselageRoom } from './FuselageRoom';
import { FuselageRooms } from './FuselageRooms';

type Props = {
	session?: Session;
	room?: RoomItem;
	onSession: (session: Session) => void;
	onOpen: (room: RoomItem) => void;
	onBack: () => void;
	onLogout: () => void;
};

export function FuselageChat({ session, room, onSession, onOpen, onBack, onLogout }: Props) {
	const [gallery, setGallery] = useState(false);

	let screen: ReactNode;
	if (!session) {
		screen = <FuselageLogin onSession={onSession} />;
	} else if (room) {
		screen = <FuselageRoom session={session} room={room} onBack={onBack} />;
	} else if (gallery) {
		screen = (
			<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16 }}>
				<Pressable onPress={() => setGallery(false)} testID='gallery-back'>
					<RNText style={{ fontSize: 16, paddingBottom: 8 }}>{'< Back'}</RNText>
				</Pressable>
				<ScrollView style={{ flex: 1 }} contentInsetAdjustmentBehavior='never'>
					<Content />
				</ScrollView>
			</View>
		);
	} else {
		screen = <FuselageRooms session={session} onOpen={onOpen} onLogout={onLogout} onGallery={() => setGallery(true)} />;
	}

	return (
		<FuselageProvider>
			{screen}
			<LayoutOverlay />
		</FuselageProvider>
	);
}
