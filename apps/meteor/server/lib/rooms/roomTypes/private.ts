import { isRoomFederated, isRoomNativeFederated, isRoomXMPPFederated, isRoomXMPPHostedMuc } from '@rocket.chat/core-typings';

import { RoomSettingsEnum, RoomMemberActions } from '../../../../definition/IRoomTypeConfig';
import { getPrivateRoomType } from '../../../../lib/rooms/roomTypes/private';
import { isFederationEnabled } from '../../../services/federation/utils';
import { settings } from '../../../settings';
import { roomCoordinator } from '../roomCoordinator';

const PrivateRoomType = getPrivateRoomType(roomCoordinator);

roomCoordinator.add(PrivateRoomType, {
	allowRoomSettingChange(room, setting) {
		if (isRoomFederated(room)) {
			if (isRoomNativeFederated(room) && isFederationEnabled()) {
				return true;
			}
			return false;
		}
		switch (setting) {
			case RoomSettingsEnum.JOIN_CODE:
				// A members-only room hosted over XMPP takes a password under the FMN profile (fmn-spiral-6 managed-rooms R14)
				return isRoomXMPPHostedMuc(room) && settings.get('XMPP_Server_FMN_Profile') === true;
			case RoomSettingsEnum.BROADCAST:
				return Boolean(room.broadcast);
			case RoomSettingsEnum.READ_ONLY:
				return !room.broadcast;
			case RoomSettingsEnum.REACT_WHEN_READ_ONLY:
				return Boolean(!room.broadcast && room.ro);
			case RoomSettingsEnum.E2E:
				return settings.get('E2E_Enable') === true;
			case RoomSettingsEnum.SYSTEM_MESSAGES:
			default:
				return true;
		}
	},

	async allowMemberAction(_room, action, _userId) {
		if (isRoomFederated(_room)) {
			if (isRoomNativeFederated(_room) && isFederationEnabled()) {
				return true;
			}
			return false;
		}
		switch (action) {
			case RoomMemberActions.BLOCK:
				return false;
			default:
				return true;
		}
	},

	async roomName(room, _userId?) {
		if (room.prid || isRoomFederated(room) || isRoomXMPPFederated(room)) {
			return room.fname;
		}
		if (settings.get('UI_Allow_room_names_with_special_chars')) {
			return room.fname || room.name;
		}

		return room.name;
	},

	isGroupChat(_room) {
		return true;
	},

	includeInDashboard() {
		return true;
	},
});
