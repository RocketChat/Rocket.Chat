/*
 * Mentions is a named function that will process Mentions
 * @param {Object} message - The message object
 */
import { isE2EEMessage, type IMessage, type IRoom, type IUser } from '@rocket.chat/core-typings';

import { type MentionsParserArgs, MentionsParser } from '../../../../lib/MentionsParser';
import { extractMentionsFromMessageAST } from '../../messages/extractMentionsFromMessageAST';

type MentionsServerArgs = MentionsParserArgs & {
	messageMaxAll: () => number;
	getChannels: (c: string[]) => Promise<Pick<IRoom, '_id' | 'name' | 'fname' | 'federated'>[]>;
	getUsers: (u: string[]) => Promise<{ type: 'team' | 'user'; _id: string; username?: string; name?: string }[]>;
	getUser: (u: string) => Promise<IUser | null>;
	getTotalChannelMembers: (rid: string) => Promise<number>;
	onMaxRoomMembersExceeded: ({ sender, rid }: { sender: IMessage['u']; rid: string }) => Promise<void>;
};

const toStoredUsername = (mention: string): string => {
	const bare = mention.trim().replace(/^@+/, '');
	const isFederatedUserId = bare.includes(':');
	return isFederatedUserId ? `@${bare}` : bare;
};

const isGroupMention = (mention: string): boolean => mention === 'all' || mention === 'here';

const withoutTrailingPeriods = (mention: string): string => mention.replace(/(?<!\.)\.+$/, '');

export class MentionsServer extends MentionsParser {
	messageMaxAll: MentionsServerArgs['messageMaxAll'];

	getChannels: MentionsServerArgs['getChannels'];

	getUsers: MentionsServerArgs['getUsers'];

	getUser: MentionsServerArgs['getUser'];

	getTotalChannelMembers: MentionsServerArgs['getTotalChannelMembers'];

	onMaxRoomMembersExceeded: MentionsServerArgs['onMaxRoomMembersExceeded'];

	constructor(args: MentionsServerArgs) {
		super(args);

		this.messageMaxAll = args.messageMaxAll;
		this.getChannels = args.getChannels;
		this.getUsers = args.getUsers;
		this.getUser = args.getUser;
		this.getTotalChannelMembers = args.getTotalChannelMembers;
		this.onMaxRoomMembersExceeded =
			args.onMaxRoomMembersExceeded ||
			(() => {
				/* do nothing */
			});
	}

	async getUsersByMentions(message: IMessage): Promise<IMessage['mentions']> {
		const { msg, rid, u: sender, e2eMentions }: Pick<IMessage, 'msg' | 'rid' | 'u' | 't' | 'e2eMentions'> = message;

		const mentions =
			isE2EEMessage(message) && e2eMentions?.e2eUserMentions && e2eMentions?.e2eUserMentions.length > 0
				? e2eMentions?.e2eUserMentions
				: this.getUserMentions(msg);

		return this.convertMentionsToUsers(mentions, rid, sender);
	}

	async convertMentionsToUsers(mentions: string[], rid: string, sender: IMessage['u']): Promise<IMessage['mentions']> {
		const names = new Set(mentions.map(toStoredUsername));
		const usernames = [...names].filter((name) => !isGroupMention(name));

		const users = usernames.length ? await this.getUsers(usernames) : [];

		// Usernames may end with a period, so it only counts as the end of the sentence when nobody has that exact name
		const found = new Set(users.map(({ type, username, name }) => (type === 'team' ? name : username)));
		const namesBeforePeriod = new Set(
			usernames
				.filter((name) => name.endsWith('.') && !found.has(name))
				.map(withoutTrailingPeriods)
				.filter((name) => name && !names.has(name)),
		);
		const usernamesBeforePeriod = [...namesBeforePeriod].filter((name) => !isGroupMention(name));

		return [
			...(await this.convertGroupMentions([...names, ...namesBeforePeriod].filter(isGroupMention), rid, sender)),
			...users,
			...(usernamesBeforePeriod.length ? await this.getUsers(usernamesBeforePeriod) : []),
		];
	}

	private async convertGroupMentions(mentions: string[], rid: string, sender: IMessage['u']): Promise<{ _id: string; username: string }[]> {
		if (mentions.length === 0) {
			return [];
		}

		if (this.messageMaxAll() > 0 && (await this.getTotalChannelMembers(rid)) > this.messageMaxAll()) {
			await this.onMaxRoomMembersExceeded({ sender, rid });
			return [];
		}

		return mentions.map((mention) => ({ _id: mention, username: mention }));
	}

	async getChannelbyMentions(message: IMessage) {
		const { msg, e2eMentions }: Pick<IMessage, 'msg' | 't' | 'e2eMentions'> = message;

		const channels =
			isE2EEMessage(message) && e2eMentions?.e2eChannelMentions && e2eMentions?.e2eChannelMentions.length > 0
				? e2eMentions?.e2eChannelMentions
				: this.getChannelMentions(msg);
		return this.convertMentionsToChannels(channels);
	}

	async convertMentionsToChannels(channels: string[]): Promise<Pick<IRoom, '_id' | 'name' | 'fname' | 'federated'>[]> {
		// Most messages don't mention any channel; skip the (empty) database
		// query entirely in that case. An empty $in matches nothing anyway.
		if (channels.length === 0) {
			return [];
		}

		return this.getChannels(channels.map((c) => (c.startsWith('#') ? c.substring(1) : c)));
	}

	async execute(message: IMessage) {
		if (message.md) {
			const { mentions, channels } = extractMentionsFromMessageAST(message.md);
			message.mentions = await this.convertMentionsToUsers(mentions, message.rid, message.u);
			message.channels = await this.convertMentionsToChannels(channels);
			return message;
		}

		message.mentions = await this.getUsersByMentions(message);
		message.channels = await this.getChannelbyMentions(message);

		return message;
	}
}
