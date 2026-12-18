import { after, before, describe, it, mock } from 'node:test';

import { buildOperation } from '@rocket.chat/http-router';
import { isAISearchProps, isSearchAnswerProps } from '@rocket.chat/rest-typings';
import { expect } from 'chai';

describe('MCP catalog - intelligent search', () => {
	let getCuratedTools: (typeof import('./catalog'))['getCuratedTools'];
	let getExtendedTools: (typeof import('./catalog'))['getExtendedTools'];

	const findTool = (name: string) => getExtendedTools().find((tool) => tool.name === name);

	before(async () => {
		mock.module('../../../../server/api', {
			exports: {
				API: {
					api: {
						typedRoutes: {
							'/api/v1/ai.search': {
								get: buildOperation('GET', '/api/v1/ai.search', { authRequired: true, tags: [], query: isAISearchProps }),
							},
							'/api/v1/ai.search.answer': {
								post: buildOperation('POST', '/api/v1/ai.search.answer', { authRequired: true, tags: [], body: isSearchAnswerProps }),
							},
							'/api/v1/ai.llm.models': {
								get: buildOperation('GET', '/api/v1/ai.llm.models', { authRequired: true, tags: [] }),
							},
						},
						querySchemas: {
							'/api/v1/ai.search': { get: isAISearchProps.schema },
						},
					},
				},
			},
		});

		({ getCuratedTools, getExtendedTools } = await import('./catalog'));
	});

	after(() => {
		mock.restoreAll();
	});

	it('exposes ai.search and ai.search.answer in the extended toolset', () => {
		expect(findTool('get_ai_search')).to.include({ path: '/api/v1/ai.search', method: 'get' });
		expect(findTool('post_ai_search_answer')).to.include({ path: '/api/v1/ai.search.answer', method: 'post' });
	});

	it('keeps intelligent search out of the curated toolset', () => {
		const curatedPaths = getCuratedTools().map((tool) => tool.path);

		expect(curatedPaths).to.not.include('/api/v1/ai.search');
		expect(curatedPaths).to.not.include('/api/v1/ai.search.answer');
	});

	it('never exposes the LLM model list', () => {
		const paths = [...getCuratedTools(), ...getExtendedTools()].map((tool) => tool.path);

		expect(paths).to.not.include('/api/v1/ai.llm.models');
	});

	it('advertises every search filter and requires the query', () => {
		const inputSchema = findTool('get_ai_search')?.inputSchema as { required?: string[]; properties?: Record<string, unknown> };

		expect(inputSchema.properties).to.have.all.keys(
			'query',
			'intelligentCount',
			'rid',
			'rids',
			'roomNames',
			'fromUsername',
			'fromUsernames',
			'startDate',
			'endDate',
			'searchType',
		);
		expect(inputSchema.required).to.deep.equal(['query']);
	});

	it('advertises that the answer tool needs a query and messages with an id', () => {
		const inputSchema = findTool('post_ai_search_answer')?.inputSchema as {
			required?: string[];
			properties?: { messages?: { items?: { required?: string[] } } };
		};

		expect(inputSchema.required).to.include.members(['query', 'messages']);
		expect(inputSchema.properties?.messages?.items?.required).to.include('_id');
	});
});
