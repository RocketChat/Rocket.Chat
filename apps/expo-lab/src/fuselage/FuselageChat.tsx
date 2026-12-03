import { useState } from 'react';
import { Pressable, ScrollView, Text as RNText, View } from 'react-native';

import type { RoomItem } from '../api';
import { Content } from '../GalleryContent';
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

	return (
		<FuselageProvider>
			{!session ? (
				<FuselageLogin onSession={onSession} />
			) : room ? (
				<FuselageRoom session={session} room={room} onBack={onBack} />
			) : gallery ? (
				<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16 }}>
					<Pressable onPress={() => setGallery(false)} testID='gallery-back'>
						<RNText style={{ fontSize: 16, paddingBottom: 8 }}>{'< Back'}</RNText>
					</Pressable>
					<ScrollView style={{ flex: 1 }} contentInsetAdjustmentBehavior='never'>
						<Content />
					</ScrollView>
				</View>
			) : (
				<FuselageRooms session={session} onOpen={onOpen} onLogout={onLogout} onGallery={() => setGallery(true)} />
			)}
			<LayoutOverlay />
		</FuselageProvider>
	);
}
