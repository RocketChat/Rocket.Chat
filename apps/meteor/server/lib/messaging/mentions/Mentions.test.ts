import { beforeEach, describe, it } from 'node:test';

import { parse } from '@rocket.chat/message-parser';
import { expect } from 'chai';

import { MentionsServer } from './Mentions';
import { createFakeMessage } from '../../../../tests/mocks/data';

let mention: MentionsServer;

describe('Mention Server', () => {
	beforeEach(() => {
		mention = new MentionsServer({
			pattern: () => '[0-9a-zA-Z-_.]+',
			messageMaxAll: () => 4,
			getUsers: async (usernames) =>
				[
					{
						_id: '1',
						type: 'user' as const,
						username: 'rocket.cat',
					},
					{
						_id: '2',
						type: 'user' as const,
						username: 'jon',
					},
					{
						_id: '3',
						type: 'user' as const,
						username: '@bridge.bot:matrix.org',
					},
				].filter((user) => usernames.includes(user.username)),
			async getChannels(channels) {
				return [
					{
						_id: '1',
						name: 'general',
					},
				].filter((channel) => channels.includes(channel.name));
			},
			getUser: async () => null,
			onMaxRoomMembersExceeded: async () => undefined,
			getTotalChannelMembers: async () => 2,
		});
	});

	describe('getUsersByMentions', () => {
		describe('for @all but the number of users is greater than messageMaxAll', () => {
			beforeEach(() => {
				mention.getTotalChannelMembers = async () => 5;
			});
			it('should return nothing', async () => {
				const message = createFakeMessage({
					msg: '@all',
				});

				const result = await mention.getUsersByMentions(message);
				expect(result).to.deep.equal([]);
			});
		});
		describe('for one user', () => {
			it('should return "all"', async () => {
				const message = createFakeMessage({
					msg: '@all',
				});
				const expected = [
					{
						_id: 'all',
						username: 'all',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});
			it('should return "here"', async () => {
				const message = createFakeMessage({
					msg: '@here',
				});
				const expected = [
					{
						_id: 'here',
						username: 'here',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});
			it('should return "rocket.cat"', async () => {
				const message = createFakeMessage({
					msg: '@rocket.cat',
				});
				const expected = [
					{
						_id: '1',
						type: 'user',
						username: 'rocket.cat',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});
		});
		describe('for two user', () => {
			it('should return "all and here"', async () => {
				const message = createFakeMessage({
					msg: '@all @here',
				});
				const expected = [
					{
						_id: 'all',
						username: 'all',
					},
					{
						_id: 'here',
						username: 'here',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});
			it('should return "here and rocket.cat"', async () => {
				const message = createFakeMessage({
					msg: '@here @rocket.cat',
				});
				const expected = [
					{
						_id: 'here',
						username: 'here',
					},
					{
						_id: '1',
						type: 'user',
						username: 'rocket.cat',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});

			it('should return "here, rocket.cat, jon"', async () => {
				const message = createFakeMessage({
					msg: '@here @rocket.cat @jon',
				});
				const expected = [
					{
						_id: 'here',
						username: 'here',
					},
					{
						_id: '1',
						type: 'user',
						username: 'rocket.cat',
					},
					{
						_id: '2',
						type: 'user',
						username: 'jon',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(expected).to.be.deep.equal(result);
			});
		});

		describe('for a federated user', () => {
			it('should return the user stored under its full id', async () => {
				const message = createFakeMessage({
					msg: 'hi @bridge.bot:matrix.org',
				});
				const expected = [
					{
						_id: '3',
						type: 'user',
						username: '@bridge.bot:matrix.org',
					},
				];
				const result = await mention.getUsersByMentions(message);
				expect(result).to.be.deep.equal(expected);
			});
		});

		describe('for an unknow user', () => {
			it('should return "nothing"', async () => {
				const message = createFakeMessage({
					msg: '@unknow',
				});

				const result = await mention.getUsersByMentions(message);
				expect(result).to.deep.equal([]);
			});
		});
	});
	describe('getChannelbyMentions', () => {
		it('should return the channel "general"', async () => {
			const message = createFakeMessage({
				msg: '#general',
			});
			const expected = [
				{
					_id: '1',
					name: 'general',
				},
			];
			const result = await mention.getChannelbyMentions(message);
			expect(result).to.be.deep.equal(expected);
		});
		it('should return nothing"', async () => {
			const message = createFakeMessage({
				msg: '#unknow',
			});

			const result = await mention.getChannelbyMentions(message);
			expect(result).to.deep.equal([]);
		});
	});
	describe('execute', () => {
		it('should return the channel "general"', async () => {
			const message = createFakeMessage({
				msg: '#general',
			});
			const expected = [
				{
					_id: '1',
					name: 'general',
				},
			];
			const result = await mention.getChannelbyMentions(message);
			expect(result).to.be.deep.equal(expected);
		});
		it('should resolve local and federated users mentioned in the parsed message', async () => {
			const msg = '@rocket.cat @bridge.bot:matrix.org @@bridge.bot:matrix.org';
			const result = await mention.execute(createFakeMessage({ msg, md: parse(msg) }));
			expect(result.mentions).to.be.deep.equal([
				{
					_id: '1',
					type: 'user',
					username: 'rocket.cat',
				},
				{
					_id: '3',
					type: 'user',
					username: '@bridge.bot:matrix.org',
				},
			]);
		});
		it('should return nothing"', async () => {
			const message = createFakeMessage({
				msg: '#unknow',
			});
			const expected = {
				...message,
				mentions: [],
				channels: [],
			};
			const result = await mention.execute(message);
			expect(result).to.be.deep.equal(expected);
		});
	});

	describe('getUserMentions', () => {
		describe('for message with only an md link', () => {
			const result: string[] = [];
			[
				'[@rocket.cat](https://rocket.chat)',
				'[@rocket.cat](https://rocket.chat) hello',
				'[@rocket.cat](https://rocket.chat) hello how are you?',
				'[test](https://rocket.chat)',
			].forEach((text) => {
				it(`should return "${JSON.stringify(result)}" from "${text}"`, () => {
					expect(result).to.be.deep.equal(mention.getUserMentions(text));
				});
			});
		});

		describe('for message with md link and text', () => {
			const result = ['@sauron'];
			[
				'@sauron please work on [user@password](https://rocket.chat)',
				'@sauron hello [user@password](https://rocket.chat) hello',
				'[user@password](https://rocket.chat) hello @sauron',
				'@sauron please work on [user@password](https://rocket.chat) hello',
			].forEach((text) => {
				it(`should return "${JSON.stringify(result)}" from "${text}"`, () => {
					expect(result).to.be.deep.equal(mention.getUserMentions(text));
				});
			});
		});
	});

	describe('getChannelMentions', () => {
		describe('for message with md link', () => {
			const result: string[] = [];
			[
				'[#general](https://rocket.chat)',
				'[#general](https://rocket.chat) hello',
				'[#general](https://rocket.chat) hello how are you?',
				'[test #general #other](https://rocket.chat)',
			].forEach((text) => {
				it(`should return "${JSON.stringify(result)}" from "${text}"`, () => {
					expect(result).to.be.deep.equal(mention.getChannelMentions(text));
				});
			});
		});

		describe('for message with md link and text', () => {
			const result = ['#somechannel'];
			[
				'#somechannel please [user#password](https://rocket.chat)',
				'#somechannel hello [user#password](https://rocket.chat) hello',
				'[user#password](https://rocket.chat) hello #somechannel',
				'#somechannel join [#general on #other](https://rocket.chat)',
			].forEach((text) => {
				it(`should return "${JSON.stringify(result)}" from "${text}"`, () => {
					expect(result).to.be.deep.equal(mention.getChannelMentions(text));
				});
			});
		});
	});
});
