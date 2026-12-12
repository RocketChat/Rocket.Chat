import { getCuratedTools, getExtendedTools } from './catalog';

jest.mock('../../../../server/api', () => {
	const { buildOperation } = jest.requireActual('@rocket.chat/http-router');
	const { isAISearchProps, isSearchAnswerProps } = jest.requireActual('@rocket.chat/rest-typings');

	return {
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
			},
		},
	};
});

const findTool = (name: string) => getExtendedTools().find((tool) => tool.name === name);

describe('MCP catalog - intelligent search', () => {
	it('exposes ai.search and ai.search.answer in the extended toolset', () => {
		expect(findTool('get_ai_search')).toMatchObject({ path: '/api/v1/ai.search', method: 'get' });
		expect(findTool('post_ai_search_answer')).toMatchObject({ path: '/api/v1/ai.search.answer', method: 'post' });
	});

	it('keeps intelligent search out of the curated toolset', () => {
		const curatedPaths = getCuratedTools().map((tool) => tool.path);

		expect(curatedPaths).not.toContain('/api/v1/ai.search');
		expect(curatedPaths).not.toContain('/api/v1/ai.search.answer');
	});

	it('never exposes the LLM model list', () => {
		const paths = [...getCuratedTools(), ...getExtendedTools()].map((tool) => tool.path);

		expect(paths).not.toContain('/api/v1/ai.llm.models');
	});

	it('advertises that the answer tool needs a query and messages with an id', () => {
		const inputSchema = findTool('post_ai_search_answer')?.inputSchema as {
			required?: string[];
			properties?: { messages?: { items?: { required?: string[] } } };
		};

		expect(inputSchema.required).toEqual(expect.arrayContaining(['query', 'messages']));
		expect(inputSchema.properties?.messages?.items?.required).toContain('_id');
	});
});
