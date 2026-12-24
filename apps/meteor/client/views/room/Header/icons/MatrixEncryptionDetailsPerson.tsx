import type { IRoom } from '@rocket.chat/core-typings';
import { Button, ButtonGroup, Callout, Field, FieldRow, Tag, Text } from '@rocket.chat/fuselage';
import { useUserDisplayName } from '@rocket.chat/ui-client';
import { useUser, useUserSubscriptionByName } from '@rocket.chat/ui-contexts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMatrixPeerAccess } from '../../hooks/useUserInfoActions/actions/useMatrixPeerAccess';
import useVerifyMatrixPeer from '../../hooks/useUserInfoActions/actions/useVerifyMatrixPeer';
import { matrixPersonTrust, type MatrixRoomPerson } from './useMatrixRoomStatus';

type MatrixEncryptionDetailsPersonProps = {
	room: IRoom;
	person: MatrixRoomPerson;
	userId: string;
	currentDeviceId: string;
	ownChanged: boolean;
};

const MatrixEncryptionDetailsPerson = ({ room, person, userId, currentDeviceId, ownChanged }: MatrixEncryptionDetailsPersonProps) => {
	const { t } = useTranslation();
	const { peer, sessions, changed } = person;
	const { verified, unsigned } = matrixPersonTrust(person);
	const [expanded, setExpanded] = useState(unsigned);
	const access = useMatrixPeerAccess(room, peer);
	const verify = useVerifyMatrixPeer();
	const own = peer === userId;
	const remote = peer.slice(peer.indexOf(':')) !== userId.slice(userId.indexOf(':'));
	const account = useUser();
	const username = peer.slice(1, peer.indexOf(':'));
	const subscription = useUserSubscriptionByName(remote ? peer : username);
	const directName = subscription?.t === 'd' ? subscription.fname : undefined;
	const name = own ? account?.name : directName;
	const displayName = useUserDisplayName({ name, username });
	const canVerify = !own && access && !ownChanged && !unsigned && (room.t === 'd' || (remote && (!verified || changed || access.rid)));
	const action = () => {
		if (changed) return t('Federation_Matrix_Verify_again');
		return verified ? t('Federation_Matrix_Verify_view') : t('Federation_Matrix_Verify_user');
	};
	const status = () => {
		if (changed) return t('E2E_room_identity_changed');
		if (own && sessions.length === 1 && sessions[0].deviceId === currentDeviceId) return t('Federation_Matrix_Current_device');
		return verified ? t('Verified') : t('Not_verified');
	};

	return (
		<Field role='group' aria-label={peer}>
			<FieldRow>
				<Text fontScale='p2m'>{displayName}</Text>
				<Tag>{status()}</Tag>
			</FieldRow>
			<Text>{peer}</Text>
			<ButtonGroup wrap>
				{sessions.length > 0 && (
					<Button aria-expanded={expanded} onPress={() => setExpanded(!expanded)}>
						{expanded ? t('E2E_room_hide_sessions') : t('E2E_room_show_sessions', { count: sessions.length })}
					</Button>
				)}
				{canVerify && (
					<Button icon='shield-check' data-peer={peer} onPress={() => verify(room, peer)}>
						{action()}
					</Button>
				)}
			</ButtonGroup>
			{unsigned && <Callout type='warning'>{t('Federation_Matrix_Unsigned_device')}</Callout>}
			{expanded &&
				sessions.map(({ deviceId, displayName, verified, unsigned }) => (
					<Field key={deviceId}>
						{displayName && (
							<FieldRow>
								<Text>{t('Name')}</Text>
								<Text>{displayName}</Text>
							</FieldRow>
						)}
						<FieldRow>
							<Text>{deviceId}</Text>
							{own && deviceId === currentDeviceId && <Text>{t('Federation_Matrix_Current_device')}</Text>}
							{unsigned && <Text>{t('E2E_room_unsigned_device')}</Text>}
							{!changed && !unsigned && <Text>{verified ? t('Verified') : t('Not_verified')}</Text>}
						</FieldRow>
					</Field>
				))}
		</Field>
	);
};

export default MatrixEncryptionDetailsPerson;
