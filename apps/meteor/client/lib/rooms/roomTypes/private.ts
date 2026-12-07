import type { AtLeast, IRoom } from '@rocket.chat/core-typings';
import { isRoomFederated, isRoomXMPPFederated, isRoomXMPPHostedMuc } from '@rocket.chat/core-typings';

import type { IRoomTypeClientDirectives } from '../../../../definition/IRoomTypeConfig';
import { RoomSettingsEnum, RoomMemberActions, UiTextContext } from '../../../../definition/IRoomTypeConfig';
import { getPrivateRoomType } from '../../../../lib/rooms/roomTypes/private';
import { Rooms } from '../../../stores';
import * as Federation from '../../federation/Federation';
import { getRoomAvatarURL } from '../../getRoomAvatarURL';
import { settings } from '../../settings';
import { roomCoordinator } from '../roomCoordinator';

export const PrivateRoomType = getPrivateRoomType(roomCoordinator);

roomCoordinator.add(
	{
		...PrivateRoomType,
		label: 'Private_Groups',
	},
	{
		allowRoomSettingChange(room, setting) {
			if (isRoomFederated(room)) {
				return Federation.isRoomSettingAllowed(room, setting);
			}
			switch (setting) {
				case RoomSettingsEnum.JOIN_CODE:
					// A members-only room hosted over XMPP takes a password under the FMN profile (fmn-spiral-6 managed-rooms R14)
					return isRoomXMPPHostedMuc(room) && settings.peek('XMPP_Server_FMN_Profile') === true;
				case RoomSettingsEnum.BROADCAST:
					return Boolean(room.broadcast);
				case RoomSettingsEnum.READ_ONLY:
					return !room.broadcast;
				case RoomSettingsEnum.REACT_WHEN_READ_ONLY:
					return Boolean(!room.broadcast && room.ro);
				case RoomSettingsEnum.E2E:
					return settings.peek('E2E_Enable') === true;
				case RoomSettingsEnum.SYSTEM_MESSAGES:
				default:
					return true;
			}
		},

		allowMemberAction(_room, action, showingUserId, userSubscription) {
			if (isRoomFederated(_room)) {
				return Federation.actionAllowed(_room, action, showingUserId, userSubscription);
			}
			switch (action) {
				case RoomMemberActions.BLOCK:
					return false;
				default:
					return true;
			}
		},

		roomName(roomData) {
			if (roomData.prid || isRoomFederated(roomData) || isRoomXMPPFederated(roomData)) {
				return roomData.fname;
			}
			if (settings.peek('UI_Allow_room_names_with_special_chars')) {
				return roomData.fname || roomData.name;
			}

			return roomData.name;
		},

		isGroupChat(_room) {
			return true;
		},

		getUiText(context) {
			switch (context) {
				case UiTextContext.HIDE_WARNING:
					return 'Hide_Group_Warning';
				case UiTextContext.LEAVE_WARNING:
					return 'Leave_Group_Warning';
				default:
					return '';
			}
		},

		getAvatarPath(room) {
			return getRoomAvatarURL({ roomId: room._id, cache: room.avatarETag });
		},

		getIcon(room) {
			if (room.abacAttributes) {
				if (room.teamMain) {
					return 'team-shield';
				}
				return 'hash-shield';
			}

			if (room.prid) {
				return 'discussion';
			}
			if (room.teamMain) {
				return 'team-lock';
			}

			if (isRoomFederated(room) || isRoomXMPPFederated(room)) {
				return 'globe';
			}

			return 'hashtag-lock';
		},

		extractOpenRoomParams({ name }) {
			return { type: 'p', reference: name };
		},

		findRoom(identifier) {
			const predicate = (record: IRoom): boolean => {
				return record.t === 'p' && record.name === identifier;
			};
			return Rooms.state.find(predicate);
		},
	} as AtLeast<IRoomTypeClientDirectives, 'isGroupChat' | 'roomName'>,
);
