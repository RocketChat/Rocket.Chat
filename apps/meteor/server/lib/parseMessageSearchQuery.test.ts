import { describe, it } from 'node:test';

import { expect } from 'chai';

import { createFakeUser } from '../../tests/mocks/data';
import { parseMessageSearchQuery } from './parseMessageSearchQuery';

describe('parseMessageSearchQuery', () => {
	const params = {
		user: createFakeUser(),
	};

	const utcOffset = new Date().getTimezoneOffset() / 60;

	[
		{
			text: 'from:rodrigo mention:gabriel chat',
			query: {
				from: 'rodrigo',
				mention: 'gabriel',
				text: 'chat',
			},
			options: {
				projection: { score: { $meta: 'textScore' } },
				sort: { ts: -1, _id: -1 },
				skip: 0,
				limit: 20,
			},
		},
		{
			text: 'has:star',
			query: { starredBy: params.user._id },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'has:url',
			query: { hasUrl: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'has:link',
			query: { hasUrl: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'is:pinned',
			query: { pinned: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'has:pin',
			query: { pinned: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'has:location',
			query: { hasLocation: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'has:map',
			query: { hasLocation: true },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'label:label',
			query: { label: 'label' },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'label:label1 label:label2',
			query: { label: 'label2' },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-title:title',
			query: { fileTitle: 'title' },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:description',
			query: {
				fileDescription: 'description',
			},
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:"description"',
			query: {
				fileDescription: 'description',
			},
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-title:"monthly report"',
			query: {
				fileTitle: 'monthly report',
			},
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:отчет follow-up needed',
			query: {
				fileDescription: 'отчет',
				text: 'follow-up needed',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-title:"🚀 launch plan" notes later',
			query: {
				fileTitle: '🚀 launch plan',
				text: 'notes later',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'notes later file-title:"🚀 launch plan"',
			query: {
				fileTitle: '🚀 launch plan',
				text: 'notes later',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:report2024 file-title:Q1-review pending',
			query: {
				fileDescription: 'report2024',
				fileTitle: 'Q1\\-review',
				text: 'pending',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:"中 文 测 试" file-title:"报 表" 其他内容',
			query: {
				fileDescription: '中 文 测 试',
				fileTitle: '报 表',
				text: '其他内容',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:отчет file-title:"финансовый план" завершено',
			query: {
				fileDescription: 'отчет',
				fileTitle: 'финансовый план',
				text: 'завершено',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-title:"🔥 final version" confirm now',
			query: {
				fileTitle: '🔥 final version',
				text: 'confirm now',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'file-desc:"launch" from:username new plans',
			query: {
				fileDescription: 'launch',
				from: 'username',
				text: 'new plans',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'mention:someone file-desc:"budget 💰" file update',
			query: {
				fileDescription: 'budget 💰',
				mention: 'someone',
				text: 'file update',
			},
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'before:01-01-2023',
			query: { date: { through: new Date(2023, 0, 1, utcOffset) } },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'after:01-01-2023',
			query: { date: { start: new Date(2023, 0, 2, utcOffset) } },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'on:01-01-2023',
			query: { date: { start: new Date(2023, 0, 1, utcOffset), before: new Date(2023, 0, 2, utcOffset) } },
			options: { projection: {}, sort: { ts: -1 }, skip: 0, limit: 20 },
		},
		{
			text: 'order:asc',
			query: {},
			options: { projection: {}, sort: { ts: 1 }, skip: 0, limit: 20 },
		},
		{
			text: 'hello world',
			query: { text: 'hello world' },
			options: { projection: { score: { $meta: 'textScore' } }, sort: { ts: -1, _id: -1 }, skip: 0, limit: 20 },
		},
	].forEach(({ text, query: expectedQuery, options: expectedOptions }) => {
		it(`should parse ${JSON.stringify(text)}`, () => {
			const { query, options } = parseMessageSearchQuery(text, params);
			expect(query).to.deep.equal(expectedQuery);
			expect(options).to.deep.equal(expectedOptions);
		});
	});
});
