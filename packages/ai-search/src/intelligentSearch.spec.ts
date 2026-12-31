import { filterSemanticCandidatesByMinimumSimilarity } from './fusion.js';
import {
	buildIntelligentSearchPipelineFilters,
	getSemanticDistanceThreshold,
	isIntelligentSearchErrorCode,
	normalizeIntelligentSearchCandidates,
	normalizeSimilarityPercent,
	searchIntelligentPipeline,
} from './intelligentSearch.js';
import type { AIServiceFetch } from './types.js';

describe('AI Search intelligent search helpers', () => {
	describe('normalizeSimilarityPercent', () => {
		it('normalizes invalid and out-of-range values', () => {
			expect(normalizeSimilarityPercent(undefined)).toBe(0);
			expect(normalizeSimilarityPercent('abc')).toBe(0);
			expect(normalizeSimilarityPercent(-10)).toBe(0);
			expect(normalizeSimilarityPercent(101)).toBe(100);
			expect(normalizeSimilarityPercent(72.9)).toBe(72);
		});
	});

	describe('getSemanticDistanceThreshold', () => {
		it('converts minimum similarity to pipeline distance threshold', () => {
			expect(getSemanticDistanceThreshold(89)).toBe(0.11);
			expect(getSemanticDistanceThreshold(0)).toBe(1);
			expect(getSemanticDistanceThreshold(100)).toBe(0);
		});
	});

	describe('normalizeIntelligentSearchCandidates', () => {
		it.each(['semantic', 'keyword'] as const)('counts unique messages toward the %s candidate limit', (source) => {
			const results = normalizeIntelligentSearchCandidates(
				[
					{ id: 'm1', score: 0.1 },
					{ id: 'm1', score: 0.2 },
					{ id: 'm2', score: 0.3 },
				],
				[],
				2,
				undefined,
				source,
			);

			expect(results.map(({ msgId }) => msgId)).toEqual(['m1', 'm2']);
			expect(results[0].semanticSimilarity).toBe(source === 'semantic' ? 0.9 : undefined);
		});

		it('normalizes supported pipeline response shapes and score formats', () => {
			const results = normalizeIntelligentSearchCandidates(
				{
					results: [
						{ metadata: { room_id: 'r1', msg_id: 'm1', text: 'metadata text', score: 0.11 } },
						{ external_identifier: 'r2:m2', content: 'content text', similarity: 0.49 },
						{ id: 'm3', rid: 'r3', document: 'document text', distance: 0.12 },
						{ metadata: { room_id: 'r4', msg_id: 'm4', score: null, similarity: '' }, text: 'no numeric score' },
						{ text: 'missing ids' },
					],
				},
				[],
				10,
			);

			expect(results).toEqual([
				{
					_id: 'm1',
					rid: 'r1',
					msgId: 'm1',
					pipelineText: 'metadata text',
					score: 0.89,
					semanticSimilarity: 0.89,
					semanticDistance: 0.11,
					source: 'semantic',
				},
				{
					_id: 'm2',
					rid: 'r2',
					msgId: 'm2',
					pipelineText: 'content text',
					score: 0.49,
					semanticSimilarity: 0.49,
					semanticDistance: 0.51,
					source: 'semantic',
				},
				{
					_id: 'm3',
					rid: 'r3',
					msgId: 'm3',
					pipelineText: 'document text',
					score: 0.88,
					semanticSimilarity: 0.88,
					semanticDistance: 0.12,
					source: 'semantic',
				},
				{ _id: 'm4', rid: 'r4', msgId: 'm4', pipelineText: 'no numeric score', source: 'semantic' },
			]);
		});

		it('filters by subscribed room ids only when a prefilter is provided', () => {
			const rawResults = [
				{ metadata: { room_id: 'allowed', msg_id: 'm1' }, text: 'allowed' },
				{ metadata: { room_id: 'blocked', msg_id: 'm2' }, text: 'blocked' },
			];

			expect(normalizeIntelligentSearchCandidates(rawResults, [], 10)).toHaveLength(2);
			expect(normalizeIntelligentSearchCandidates(rawResults, ['allowed'], 10)).toEqual([
				{ _id: 'm1', rid: 'allowed', msgId: 'm1', pipelineText: 'allowed', source: 'semantic' },
			]);
		});

		it('honors the requested candidate limit after filtering invalid results', () => {
			const results = normalizeIntelligentSearchCandidates(
				[{ text: 'invalid' }, { metadata: { room_id: 'r1', msg_id: 'm1' } }, { metadata: { room_id: 'r2', msg_id: 'm2' } }],
				[],
				1,
			);

			expect(results).toEqual([{ _id: 'm1', rid: 'r1', msgId: 'm1', pipelineText: '', source: 'semantic' }]);
		});

		it('marks keyword candidates without adding a semantic score', () => {
			expect(
				normalizeIntelligentSearchCandidates(
					{ results: [{ metadata: { room_id: 'r1', msg_id: 'm1' }, text: 'keyword match', score: 0.42 }] },
					['r1'],
					10,
					undefined,
					'keyword',
				),
			).toEqual([
				{
					_id: 'm1',
					rid: 'r1',
					msgId: 'm1',
					pipelineText: 'keyword match',
					source: 'keyword',
				},
			]);
		});
	});

	describe('semantic score mathematics', () => {
		it.each([0, 0.1743, 0.3098, 0.3807, 1, 1.2, 2])('preserves cosine distance %s without percentage conversion', (distance) => {
			const [result] = normalizeIntelligentSearchCandidates([{ id: 'm1', distance }], [], 1);

			expect(result.semanticDistance).toBe(distance);
			expect(result.semanticSimilarity).toBeCloseTo(1 - distance, 14);
			expect(result.score).toBeCloseTo(Math.max(0, 1 - distance), 14);
		});

		it.each([-1, -0.2, 0, 0.69996, 0.7, 1])('preserves cosine similarity %s and its complementary distance', (similarity) => {
			const [result] = normalizeIntelligentSearchCandidates([{ id: 'm1', similarity }], [], 1);

			expect(result.semanticSimilarity).toBe(similarity);
			expect(result.semanticDistance).toBeCloseTo(1 - similarity, 14);
			expect(result.score).toBe(Math.max(0, similarity));
		});

		it('does not round a below-threshold candidate into eligibility', () => {
			const candidates = normalizeIntelligentSearchCandidates(
				[
					{ id: 'below', distance: 0.30004 },
					{ id: 'boundary', distance: 0.3 },
					{ id: 'above', distance: 0.29996 },
				],
				[],
				3,
			);

			expect(filterSemanticCandidatesByMinimumSimilarity(candidates, 70).map(({ msgId }) => msgId)).toEqual(['boundary', 'above']);
		});
	});

	describe('out-of-range score reporting', () => {
		const makeLogger = () => ({ debug: jest.fn(), warn: jest.fn() });

		it('warns once per call rather than once per offending candidate', () => {
			const logger = makeLogger();
			normalizeIntelligentSearchCandidates(
				[
					{ id: 'm1', distance: 45 },
					{ id: 'm2', distance: 60 },
					{ id: 'm3', distance: 0.2 },
				],
				[],
				10,
				logger,
			);

			const warnings = logger.warn.mock.calls.filter(([entry]) => String(entry.msg).includes('outside the documented cosine range'));
			expect(warnings).toHaveLength(1);
			expect(warnings[0][0]).toMatchObject({ source: 'semantic', outOfRangeCount: 2 });
		});

		it('stays silent for values inside the documented ranges', () => {
			const logger = makeLogger();
			normalizeIntelligentSearchCandidates(
				[
					{ id: 'm1', distance: 0 },
					{ id: 'm2', distance: 2 },
					{ id: 'm3', similarity: -1 },
					{ id: 'm4', similarity: 1 },
				],
				[],
				10,
				logger,
			);

			expect(logger.warn.mock.calls.filter(([entry]) => String(entry.msg).includes('cosine range'))).toHaveLength(0);
		});
	});

	describe('keyword candidate scores', () => {
		it('never reports a full-text rank as a semantic similarity', () => {
			// 0.2803 is the stronger lexical hit; read as a distance it would display as the weaker one
			const [best, worst] = normalizeIntelligentSearchCandidates(
				{
					results: [
						{ metadata: { room_id: 'r1', msg_id: 'm1' }, score: 0.2803 },
						{ metadata: { room_id: 'r2', msg_id: 'm2' }, score: 0.0183 },
					],
				},
				[],
				10,
				undefined,
				'keyword',
			);

			expect(best).not.toHaveProperty('score');
			expect(best).not.toHaveProperty('semanticSimilarity');
			expect(best).not.toHaveProperty('semanticDistance');
			expect(worst).not.toHaveProperty('score');
			expect(best.source).toBe('keyword');
		});

		it('still reports semantic similarity for semantic candidates', () => {
			const [candidate] = normalizeIntelligentSearchCandidates(
				{ results: [{ metadata: { room_id: 'r1', msg_id: 'm1' }, score: 0.2 }] },
				[],
				10,
				undefined,
				'semantic',
			);

			expect(candidate.score).toBe(0.8);
			expect(candidate.semanticSimilarity).toBe(0.8);
		});
	});

	describe('candidate timestamps', () => {
		it('carries the pipeline timestamp through for the temporal rerank stage', () => {
			const [withMetadataTs, withResultTs, withoutTs] = normalizeIntelligentSearchCandidates(
				{
					results: [
						{ metadata: { room_id: 'r1', msg_id: 'm1', timestamp: '2026-01-05T12:00:00.000Z' } },
						{ metadata: { room_id: 'r2', msg_id: 'm2' }, timestamp: '2026-02-05T12:00:00.000Z' },
						{ metadata: { room_id: 'r3', msg_id: 'm3' } },
					],
				},
				[],
				10,
			);

			expect(withMetadataTs.ts).toBe('2026-01-05T12:00:00.000Z');
			expect(withResultTs.ts).toBe('2026-02-05T12:00:00.000Z');
			expect(withoutTs).not.toHaveProperty('ts');
		});
	});

	describe('buildIntelligentSearchPipelineFilters', () => {
		it('returns undefined when no subscribed room ids are available', () => {
			expect(buildIntelligentSearchPipelineFilters([], {})).toBe(undefined);
		});

		it('serializes room, user, and date filters for the pipeline', () => {
			const startDate = new Date('2026-01-01T00:00:00.000Z');
			const endDate = new Date('2026-01-31T23:59:59.000Z');

			expect(
				buildIntelligentSearchPipelineFilters(['r1', 'r2', 'r3'], {
					rids: ['r1', 'r2'],
					fromUsername: '@alice',
					fromUsernames: ['bob', 'alice'],
					startDate,
					endDate,
				}),
			).toEqual({
				room_id: { $in: ['r1', 'r2'] },
				username: { $in: ['bob', 'alice'] },
				timestamp: { $ge: startDate.toISOString(), $le: endDate.toISOString() },
			});
		});

		it('rejects explicit room filters that are not subscribed', () => {
			expect(buildIntelligentSearchPipelineFilters(['r1'], { rid: 'r2' })).toBe(undefined);
		});

		it('passes broad subscribed room filters to the pipeline', () => {
			const roomIds = Array.from({ length: 1001 }, (_, index) => `r${index}`);

			expect(buildIntelligentSearchPipelineFilters(roomIds, { fromUsername: 'alice' })).toEqual({
				room_id: { $in: roomIds },
				username: { $eq: 'alice' },
			});
		});

		it('intersects explicit room filters while preserving their order', () => {
			const roomIds = Array.from({ length: 10_000 }, (_, index) => `r${index}`);

			expect(buildIntelligentSearchPipelineFilters(roomIds, { rids: ['r9999', 'missing', 'r1'] })).toEqual({
				room_id: { $in: ['r9999', 'r1'] },
			});
		});
	});

	describe('isIntelligentSearchErrorCode', () => {
		it('recognizes only the codes the pipeline client throws', () => {
			expect(isIntelligentSearchErrorCode('error-ai-search-timeout')).toBe(true);
			expect(isIntelligentSearchErrorCode('error-ai-provider-request-failed')).toBe(false);
			expect(isIntelligentSearchErrorCode(undefined)).toBe(false);
		});
	});

	describe('searchIntelligentPipeline', () => {
		it('sends the expected bounded request to the pipeline', async () => {
			let requestUrl = '';
			let requestBody = '';
			const fetch: AIServiceFetch = async (url, options) => {
				requestUrl = url;
				requestBody = String(options.body);
				return {
					ok: true,
					status: 200,
					json: async () => ({ results: [] }),
					text: async () => '',
				};
			};

			const result = await searchIntelligentPipeline({
				query: 'fruit colors',
				config: {
					baseUrl: 'https://pipeline.example.com/',
					pipelineId: 'workspace pipeline',
					apiKey: 'key',
					apiKeySecret: 'secret',
					queryTemplate: 'semantic: {query}',
					minimumSimilarityPercent: 61,
				},
				classifications: ['user', 'admin'],
				pipelineFilters: { room_id: { $eq: 'r1' } },
				limit: 8,
				fetch,
			});

			expect(result).toEqual({ results: [] });
			expect(requestUrl).toBe('https://pipeline.example.com/pipelines/workspace%20pipeline/search');
			expect(JSON.parse(requestBody)).toEqual({
				query: 'semantic: fruit colors',
				type: 'similarity',
				classification: {
					classifications: ['user', 'admin'],
					search_type: 2,
				},
				filters: { room_id: { $eq: 'r1' } },
				params: {
					k: 8,
					threshold: 0.39,
				},
			});
		});

		// `$$`, `$&`, `$'` and `` $` `` are special in String.prototype.replace replacements.
		it('keeps `$` sequences in the query when applying the query template', async () => {
			let requestBody = '';
			const fetch: AIServiceFetch = async (_url, options) => {
				requestBody = String(options.body);
				return {
					ok: true,
					status: 200,
					json: async () => ({ results: [] }),
					text: async () => '',
				};
			};

			await searchIntelligentPipeline({
				query: "price $$5 for A$&B, then $` and $'",
				config: {
					baseUrl: 'https://pipeline.example.com/',
					pipelineId: 'pipeline',
					apiKey: 'key',
					apiKeySecret: 'secret',
					queryTemplate: 'semantic: {query} (chat)',
				},
				classifications: [],
				pipelineFilters: {},
				limit: 8,
				fetch,
			});

			expect(JSON.parse(requestBody).query).toBe("semantic: price $$5 for A$&B, then $` and $' (chat)");
		});

		it('requests keyword mode and omits threshold when semantic filtering is not applicable', async () => {
			let requestBody = '';
			const fetch: AIServiceFetch = async (_url, options) => {
				requestBody = String(options.body);

				return {
					ok: true,
					status: 200,
					json: async () => ({ results: [] }),
					text: async () => '',
				};
			};

			await searchIntelligentPipeline({
				query: 'service health',
				config: {
					baseUrl: 'https://pipeline.example.com/',
					pipelineId: 'workspace',
					apiKey: 'key',
					apiKeySecret: 'secret',
					minimumSimilarityPercent: 70,
				},
				classifications: ['user'],
				pipelineFilters: { room_id: { $in: ['r1'] } },
				limit: 5,
				fetch,
				mode: 'keyword',
			});

			expect(JSON.parse(requestBody)).toEqual({
				query: 'service health',
				type: 'search',
				classification: {
					classifications: ['user'],
					search_type: 2,
				},
				filters: { room_id: { $in: ['r1'] } },
				params: {
					k: 5,
				},
			});
		});

		const searchWith = (fetch: AIServiceFetch) =>
			searchIntelligentPipeline({
				query: 'fruit colors',
				config: {
					baseUrl: 'https://pipeline.example.com',
					pipelineId: 'workspace',
					apiKey: 'key',
					apiKeySecret: 'secret',
				},
				classifications: ['user'],
				pipelineFilters: {},
				limit: 5,
				fetch,
			});

		const respondWith =
			(status: number): AIServiceFetch =>
			async () => ({
				ok: false,
				status,
				json: async () => ({}),
				text: async () => 'failed',
			});

		it.each([
			[401, 'error-ai-search-credentials-rejected'],
			[403, 'error-ai-search-credentials-rejected'],
			[404, 'error-ai-search-pipeline-not-found'],
			[429, 'error-ai-search-unavailable'],
			[500, 'error-ai-search-unavailable'],
			[503, 'error-ai-search-unavailable'],
			[400, 'error-ai-search-request-failed'],
		])('rejects HTTP %i with %s', async (status, code) => {
			await expect(searchWith(respondWith(status))).rejects.toThrow(code);
		});

		it('rejects a request that timed out as a timeout', async () => {
			const abortError = Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' });

			await expect(
				searchWith(async () => {
					throw abortError;
				}),
			).rejects.toThrow('error-ai-search-timeout');
		});

		it('rejects a request that never reached the pipeline as unreachable', async () => {
			await expect(
				searchWith(async () => {
					throw new Error('connect ECONNREFUSED 127.0.0.1:9');
				}),
			).rejects.toThrow('error-ai-search-unreachable');
		});

		it('rejects a request blocked by SSRF protection as a blocked URL', async () => {
			await expect(
				searchWith(async () => {
					throw new Error('error-ssrf-validation-failed');
				}),
			).rejects.toThrow('error-ai-search-url-blocked');
		});
	});
});
