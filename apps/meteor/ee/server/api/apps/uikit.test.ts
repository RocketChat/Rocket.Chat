import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const AppEvents = {
	IUIKitInteractionHandler: 'IUIKitInteractionHandler',
	IUIKitLivechatInteractionHandler: 'IUIKitLivechatInteractionHandler',
};

let AppUIKitInteractionApi: any;

const withRecordedView = sinon.stub();
const recordInteractionView = sinon.stub();
const isComposerInteractionAllowed = sinon.stub();
const coreApp = { isRegistered: sinon.stub(), blockAction: sinon.stub(), viewSubmit: sinon.stub(), viewClosed: sinon.stub() };
const routerPosts: ((req: unknown, res: unknown, next: () => void) => Promise<void>)[] = [];
const routerStack: { use?: (req: unknown, res: unknown, next: () => void) => unknown; post?: (typeof routerPosts)[number] }[] = [];
const settingsGet = sinon.stub();
const loggerError = sinon.stub();

const convertToApp = sinon.stub();
const convertMessageById = sinon.stub();
const convertRoomById = sinon.stub();
const triggerEvent = sinon.stub();
const getConverters = sinon.stub();

const orch = { getConverters, triggerEvent };

const reqUser = { _id: 'user-id', username: 'user' };
const appUser = { id: 'user-id', username: 'user' };
const appMessage = { id: 'message-id' };
const appRoom = { id: 'room-id' };

const buildRes = () => {
	const res = { send: sinon.stub(), status: sinon.stub(), setHeader: sinon.stub(), headersSent: false };
	res.status.returns(res);
	return res;
};

describe('AppUIKitInteractionApi routeHandler', () => {
	before(async () => {
		const interactionResponses = await import('../../../../server/lib/uikit/interactionResponses');
		mock.module('@rocket.chat/apps', { exports: { AppEvents } });
		mock.module('@rocket.chat/core-services', { exports: { UiKitCoreApp: coreApp } });
		mock.module('express', {
			exports: {
				default: Object.assign(() => ({ disable: sinon.stub(), use: sinon.stub() }), {
					Router: () => ({
						use: (handler: NonNullable<(typeof routerStack)[number]['use']>) => routerStack.push({ use: handler }),
						post: (_path: string, handler: (typeof routerPosts)[number]) => {
							routerPosts.push(handler);
							routerStack.push({ post: handler });
						},
					}),
				}),
			},
		});
		mock.module('@rocket.chat/http-router', { exports: { nodeHandler: () => () => undefined } });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = loggerError;
				},
			},
		});
		mock.module('../../../../server/api/v1/middlewares/authentication', {
			exports: { authenticationMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next() },
		});
		mock.module('../../../../server/api/v1/middlewares/logger', { exports: { nodeLoggerMiddleware: () => () => undefined } });
		mock.module('../../../../server/lib/http/httpServer', { exports: { httpApp: { use: sinon.stub() } } });
		mock.module('../../../../server/lib/uikit/composerInteractions', { exports: { isComposerInteractionAllowed } });
		mock.module('../../../../server/lib/uikit/confirmViewFiles', { exports: { confirmViewFiles: sinon.stub().resolves() } });
		mock.module('../../../../server/lib/uikit/interactionResponses', {
			exports: { ...interactionResponses, withDefaultCloseTarget: sinon.stub().resolves() },
		});
		mock.module('../../../../server/lib/uikit/recordedViews', { exports: { recordInteractionView, withRecordedView } });
		mock.module('../../../../server/lib/uikit/reportInvalidBlocks', {
			exports: { reportInvalidInteractionBlocks: sinon.stub().returns(false) },
		});
		mock.module('../../../../server/settings', { exports: { settings: { watch: sinon.stub(), get: settingsGet } } });
		mock.module('../../lib/apps/orchestrator', { exports: { Apps: {} } });
		({ AppUIKitInteractionApi } = await import('./uikit'));
	});

	after(() => mock.restoreAll());

	let api: InstanceType<typeof AppUIKitInteractionApi>;
	let res: ReturnType<typeof buildRes>;

	beforeEach(() => {
		convertToApp.reset();
		convertMessageById.reset();
		convertRoomById.reset();
		triggerEvent.reset();
		getConverters.reset();
		withRecordedView.reset();
		recordInteractionView.reset();
		isComposerInteractionAllowed.reset();
		isComposerInteractionAllowed.resolves(true);
		coreApp.isRegistered.reset();
		coreApp.blockAction.reset();
		coreApp.viewSubmit.reset();
		coreApp.viewClosed.reset();

		convertToApp.returns(appUser);
		convertMessageById.resolves(appMessage);
		convertRoomById.resolves(appRoom);
		triggerEvent.resolves({ success: true });
		withRecordedView.callsFake(async (view) => view);
		recordInteractionView.resolves(true);
		getConverters.returns(
			new Map<string, unknown>([
				['users', { convertToApp }],
				['messages', { convertById: convertMessageById }],
				['rooms', { convertById: convertRoomById }],
			]),
		);

		api = new AppUIKitInteractionApi(orch);
		res = buildRes();
	});

	describe('rate limit', () => {
		const settingValues: Record<string, unknown> = {
			API_Enable_Rate_Limiter: true,
			API_Enable_Rate_Limiter_Limit_Time_Default: 60000,
			API_Enable_Rate_Limiter_Limit_Calls_Default: 1,
		};

		// Runs a request through the router the way express does, in registration order.
		const through = async (req: object, response: ReturnType<typeof buildRes>) => {
			for (const layer of routerStack) {
				if (layer.use) {
					let passed = false;
					await layer.use(req, response, () => {
						passed = true;
					});
					await new Promise((resolve) => setImmediate(resolve));
					if (!passed) {
						return;
					}
				} else if (layer.post) {
					await layer.post(req, response, () => undefined);
					return;
				}
			}
		};

		it('should answer 429 to a core app request once the user is over the limit', async () => {
			settingsGet.callsFake((key: string) => settingValues[key]);
			coreApp.isRegistered.resolves(true);
			coreApp.blockAction.resolves(undefined);
			const request = () => ({
				params: { id: 'app-id' },
				user: reqUser,
				headers: {},
				ip: '127.0.0.1',
				app: { get: () => undefined },
				body: {
					type: 'blockAction',
					actionId: 'a',
					triggerId: 't',
					payload: {},
					container: { type: 'message', id: 'm' },
					mid: 'm',
					rid: 'r',
				},
			});

			for (let i = 0; i < 60; i++) {
				await through(request(), buildRes());
			}
			const limited = buildRes();
			await through(request(), limited);

			expect(coreApp.blockAction.callCount).to.equal(60);
			expect(limited.status.calledWith(429)).to.equal(true);
		});
	});

	describe('composer interactions', () => {
		const composerInsert = { type: 'composer.insert', triggerId: 'trigger-id', appId: 'app-id', rid: 'room-id', text: 'hello' };
		const messageBlockAction = {
			type: 'blockAction',
			actionId: 'action-id',
			triggerId: 'trigger-id',
			payload: {},
			container: { type: 'message', id: 'container-id' },
			mid: 'message-id',
			tmid: 'thread-id',
			rid: 'room-id',
		};
		const view = { id: 'view-id', state: {} };
		const bodies = {
			blockAction: messageBlockAction,
			viewClosed: { type: 'viewClosed', rid: 'room-id', triggerId: 'trigger-id', payload: { view, isCleared: true } },
			viewSubmit: { type: 'viewSubmit', actionId: 'action-id', triggerId: 'trigger-id', rid: 'room-id', payload: { view } },
			actionButton: {
				type: 'actionButton',
				actionId: 'action-id',
				triggerId: 'trigger-id',
				rid: 'room-id',
				mid: 'message-id',
				tmid: 'thread-id',
				payload: { context: 'messageAction' },
			},
		};
		const expectedSource = {
			blockAction: { rid: 'room-id', mid: 'message-id', thread: { tmid: 'thread-id' } },
			viewClosed: { rid: 'room-id' },
			viewSubmit: { rid: 'room-id' },
			actionButton: { rid: 'room-id', mid: 'message-id', thread: { tmid: 'thread-id' } },
		};

		Object.entries(bodies).forEach(([name, body]) => {
			describe(`the answer to a ${name} of an Apps-Engine app`, () => {
				it('is checked against the room, message and thread of the interaction and sent when allowed', async () => {
					triggerEvent.resolves(composerInsert);

					await api.routeHandler({ params: { id: 'app-id' }, user: reqUser, body }, res);

					sinon.assert.calledOnceWithExactly(isComposerInteractionAllowed, composerInsert, {
						appId: 'app-id',
						userId: 'user-id',
						...expectedSource[name as keyof typeof expectedSource],
					});
					expect(res.send.calledOnceWithExactly(composerInsert)).to.equal(true);
				});

				it('is dropped when it is not allowed', async () => {
					triggerEvent.resolves(composerInsert);
					isComposerInteractionAllowed.resolves(false);

					await api.routeHandler({ params: { id: 'app-id' }, user: reqUser, body }, res);

					expect(res.send.calledOnceWithExactly({})).to.equal(true);
				});
			});
		});

		for (const name of ['blockAction', 'viewSubmit', 'viewClosed'] as const) {
			describe(`the answer to a ${name} of a core app`, () => {
				const body = bodies[name];

				const post = async () => {
					const response = buildRes();
					const next = sinon.stub();
					await routerPosts[0]({ params: { id: 'app-id' }, user: reqUser, body }, response, next);
					return response;
				};

				beforeEach(() => {
					coreApp.isRegistered.resolves(true);
					coreApp[name].resolves(composerInsert);
				});

				it('is checked against the room of the interaction and sent when allowed', async () => {
					const response = await post();

					sinon.assert.calledOnceWithMatch(isComposerInteractionAllowed, composerInsert, {
						appId: 'app-id',
						userId: 'user-id',
						rid: 'room-id',
					});
					expect(response.send.calledOnceWithExactly(composerInsert)).to.equal(true);
				});

				it('reaches the core app with the room and, for a block action, the thread', async () => {
					await post();

					sinon.assert.calledOnceWithMatch(coreApp[name], { room: 'room-id', ...(name === 'blockAction' && { tmid: 'thread-id' }) });
				});

				it('is dropped when it is not allowed', async () => {
					isComposerInteractionAllowed.resolves(false);

					const response = await post();

					expect(response.send.calledOnceWithExactly({})).to.equal(true);
				});
			});
		}
	});

	describe('a core app that fails', () => {
		it('should log the error and answer a generic one, not the message it threw', async () => {
			coreApp.isRegistered.resolves(true);
			coreApp.blockAction.rejects(new Error('database password is hunter2'));
			const response = buildRes();

			await routerPosts[0](
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'a',
						triggerId: 't',
						payload: {},
						container: { type: 'message', id: 'm' },
						mid: 'm',
						rid: 'r',
					},
				},
				response,
				sinon.stub(),
			);

			expect(response.status.calledWith(500)).to.equal(true);
			expect(response.send.calledOnceWithExactly({ error: 'Internal Server Error' })).to.equal(true);
			expect(loggerError.calledOnce).to.equal(true);
		});
	});

	describe('blockAction of a core app', () => {
		it('hands the thread of the interaction to the app', async () => {
			coreApp.isRegistered.resolves(true);
			coreApp.blockAction.resolves(undefined);

			await routerPosts[0](
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'message', id: 'container-id' },
						mid: 'message-id',
						tmid: 'thread-id',
						rid: 'room-id',
					},
				},
				buildRes(),
				sinon.stub(),
			);

			sinon.assert.calledOnceWithMatch(coreApp.blockAction, { message: 'message-id', room: 'room-id', tmid: 'thread-id' });
		});
	});

	describe('blockAction of a core app', () => {
		it('hands the thread of the interaction to the app', async () => {
			coreApp.isRegistered.resolves(true);
			coreApp.blockAction.resolves(undefined);

			await routerPosts[0](
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'message', id: 'container-id' },
						mid: 'message-id',
						tmid: 'thread-id',
						rid: 'room-id',
					},
				},
				buildRes(),
				sinon.stub(),
			);

			sinon.assert.calledOnceWithMatch(coreApp.blockAction, { message: 'message-id', room: 'room-id', tmid: 'thread-id' });
		});
	});

	describe('blockAction', () => {
		it('triggers the interaction handler with the converted user, message and room and sends the result', async () => {
			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: { blockId: 'block-id', value: 'value' },
						container: { type: 'message', id: 'container-id' },
						mid: 'message-id',
						rid: 'room-id',
					},
				},
				res,
			);

			expect(convertToApp.calledOnceWithExactly(reqUser)).to.equal(true);
			expect(convertMessageById.calledOnceWithExactly('message-id')).to.equal(true);
			expect(convertRoomById.calledOnceWithExactly('room-id')).to.equal(true);
			sinon.assert.callOrder(convertToApp, convertMessageById, convertRoomById, triggerEvent);
			expect(triggerEvent.args).to.deep.equal([
				[
					'IUIKitInteractionHandler',
					{
						type: 'blockAction',
						container: { type: 'message', id: 'container-id' },
						appId: 'app-id',
						actionId: 'action-id',
						message: appMessage,
						tmid: undefined,
						triggerId: 'trigger-id',
						payload: { blockId: 'block-id', value: 'value' },
						user: appUser,
						visitor: undefined,
						room: appRoom,
					},
				],
			]);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
			expect(res.status.called).to.equal(false);
		});

		it('triggers the livechat interaction handler with the visitor when the body has a visitor', async () => {
			const visitor = { id: 'visitor-id', username: 'guest', token: 'visitor-token' };

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: undefined,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'view', id: 'view-id' },
						rid: 'room-id',
						visitor,
					},
				},
				res,
			);

			expect(triggerEvent.firstCall.args[0]).to.equal('IUIKitLivechatInteractionHandler');
			expect(triggerEvent.firstCall.args[1].visitor).to.equal(visitor);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
		});

		it('skips message and room conversion when the body has no mid or rid', async () => {
			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'view', id: 'view-id' },
					},
				},
				res,
			);

			expect(convertMessageById.called).to.equal(false);
			expect(convertRoomById.called).to.equal(false);
			expect(triggerEvent.firstCall.args[1].message).to.equal(undefined);
			expect(triggerEvent.firstCall.args[1].room).to.equal(undefined);
		});

		it('triggers the event with undefined user, message and room when there are no converters', async () => {
			getConverters.returns(undefined);

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'message', id: 'container-id' },
						mid: 'message-id',
						rid: 'room-id',
					},
				},
				res,
			);

			expect(triggerEvent.firstCall.args[1].user).to.equal(undefined);
			expect(triggerEvent.firstCall.args[1].message).to.equal(undefined);
			expect(triggerEvent.firstCall.args[1].room).to.equal(undefined);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
		});

		it('responds 500 with the error message when the event handler throws an Error', async () => {
			triggerEvent.rejects(new Error('handler failed'));

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'view', id: 'view-id' },
					},
				},
				res,
			);

			expect(res.status.calledOnceWithExactly(500)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'handler failed' })).to.equal(true);
		});

		it('responds 500 with the thrown value when the event handler throws a non-Error', async () => {
			triggerEvent.returns(Promise.reject({ code: 'boom' }));

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'blockAction',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload: {},
						container: { type: 'view', id: 'view-id' },
					},
				},
				res,
			);

			expect(res.status.calledOnceWithExactly(500)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: { code: 'boom' } })).to.equal(true);
		});

		it('rejects without responding when converting the message fails', async () => {
			convertMessageById.rejects(new Error('conversion failed'));

			await expect(
				api.routeHandler(
					{
						params: { id: 'app-id' },
						user: reqUser,
						body: {
							type: 'blockAction',
							actionId: 'action-id',
							triggerId: 'trigger-id',
							payload: {},
							container: { type: 'message', id: 'container-id' },
							mid: 'message-id',
							rid: 'room-id',
						},
					},
					res,
				),
			).to.be.rejectedWith('conversion failed');
			expect(convertRoomById.called).to.equal(false);
			expect(triggerEvent.called).to.equal(false);
			expect(res.send.called).to.equal(false);
		});
	});

	describe('viewClosed', () => {
		it('triggers the interaction handler with the view and isCleared and sends the result', async () => {
			const view = { id: 'view-id' };

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewClosed', rid: 'room-id', payload: { view, isCleared: true }, triggerId: 'trigger-id' },
				},
				res,
			);

			expect(convertRoomById.calledOnceWithExactly('room-id')).to.equal(true);
			expect(triggerEvent.args).to.deep.equal([
				[
					'IUIKitInteractionHandler',
					{
						type: 'viewClosed',
						appId: 'app-id',
						triggerId: 'trigger-id',
						user: appUser,
						visitor: undefined,
						room: appRoom,
						payload: { view, isCleared: true },
					},
				],
			]);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
		});

		it('skips room conversion when the body has no rid', async () => {
			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewClosed', payload: { view: { id: 'view-id' } } },
				},
				res,
			);

			expect(convertRoomById.called).to.equal(false);
			expect(triggerEvent.firstCall.args[1].room).to.equal(undefined);
		});

		it('responds 500 with the error message when the event handler throws', async () => {
			triggerEvent.rejects(new Error('handler failed'));

			await api.routeHandler(
				{ params: { id: 'app-id' }, user: reqUser, body: { type: 'viewClosed', payload: { view: { id: 'view-id' } } } },
				res,
			);

			expect(res.status.calledOnceWithExactly(500)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'handler failed' })).to.equal(true);
		});

		it('answers an empty result without notifying the app when the server no longer has the view', async () => {
			withRecordedView.resolves(undefined);

			await api.routeHandler(
				{ params: { id: 'app-id' }, user: reqUser, body: { type: 'viewClosed', payload: { view: { id: 'view-id' } } } },
				res,
			);

			expect(triggerEvent.called).to.equal(false);
			expect(res.status.called).to.equal(false);
			expect(res.send.calledOnceWithExactly({})).to.equal(true);
		});
	});

	describe('viewSubmit', () => {
		it('triggers the interaction handler with the payload and sends the result', async () => {
			const payload = { view: { id: 'view-id', state: {} } };

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewSubmit', actionId: 'action-id', triggerId: 'trigger-id', payload, rid: 'room-id' },
				},
				res,
			);

			expect(triggerEvent.args).to.deep.equal([
				[
					'IUIKitInteractionHandler',
					{
						type: 'viewSubmit',
						appId: 'app-id',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						payload,
						user: appUser,
						visitor: undefined,
						room: appRoom,
					},
				],
			]);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
		});

		it('responds 500 with the error message when the event handler throws', async () => {
			triggerEvent.rejects(new Error('handler failed'));

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewSubmit', actionId: 'action-id', triggerId: 'trigger-id', payload: { view: {} } },
				},
				res,
			);

			expect(convertRoomById.called).to.equal(false);
			expect(res.status.calledOnceWithExactly(500)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'handler failed' })).to.equal(true);
		});

		it('responds 400 without notifying the app when the server no longer has the view', async () => {
			withRecordedView.resolves(undefined);

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewSubmit', actionId: 'action-id', triggerId: 'trigger-id', payload: { view: { id: 'view-id' } } },
				},
				res,
			);

			expect(triggerEvent.called).to.equal(false);
			expect(res.status.calledOnceWithExactly(400)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'The view is no longer available' })).to.equal(true);
		});

		it('responds 409 so the client keeps the view open when the view update was not delivered', async () => {
			recordInteractionView.resolves(false);

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'viewSubmit', actionId: 'action-id', triggerId: 'trigger-id', payload: { view: { id: 'view-id' } } },
				},
				res,
			);

			expect(res.status.calledOnceWithExactly(409)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'The view update was not delivered' })).to.equal(true);
		});
	});

	describe('actionButton', () => {
		it('triggers the interaction handler with the converted room and message, tmid and message text', async () => {
			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: {
						type: 'actionButton',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						rid: 'room-id',
						mid: 'message-id',
						tmid: 'thread-id',
						payload: { context: 'messageBoxAction', message: 'typed text' },
					},
				},
				res,
			);

			sinon.assert.callOrder(convertToApp, convertRoomById, convertMessageById, triggerEvent);
			expect(triggerEvent.args).to.deep.equal([
				[
					'IUIKitInteractionHandler',
					{
						type: 'actionButton',
						appId: 'app-id',
						actionId: 'action-id',
						triggerId: 'trigger-id',
						user: appUser,
						room: appRoom,
						message: appMessage,
						tmid: 'thread-id',
						payload: { context: 'messageBoxAction', message: 'typed text' },
					},
				],
			]);
			expect(res.send.calledOnceWithExactly({ success: true })).to.equal(true);
		});

		it('omits the message text from the payload when there is none', async () => {
			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'actionButton', actionId: 'action-id', triggerId: 'trigger-id', payload: { context: 'roomAction' } },
				},
				res,
			);

			expect(convertRoomById.called).to.equal(false);
			expect(convertMessageById.called).to.equal(false);
			expect(triggerEvent.firstCall.args[1].payload).to.deep.equal({ context: 'roomAction' });
		});

		it('responds 500 with the error message when the event handler throws', async () => {
			triggerEvent.rejects(new Error('handler failed'));

			await api.routeHandler(
				{
					params: { id: 'app-id' },
					user: reqUser,
					body: { type: 'actionButton', actionId: 'action-id', triggerId: 'trigger-id', payload: { context: 'roomAction' } },
				},
				res,
			);

			expect(res.status.calledOnceWithExactly(500)).to.equal(true);
			expect(res.send.calledOnceWithExactly({ error: 'handler failed' })).to.equal(true);
		});
	});

	it('responds 400 for an unknown interaction type without triggering an event', async () => {
		await api.routeHandler({ params: { id: 'app-id' }, user: reqUser, body: { type: 'unknown' } }, res);

		expect(triggerEvent.called).to.equal(false);
		expect(res.status.calledOnceWithExactly(400)).to.equal(true);
		expect(res.send.calledOnceWithExactly({ error: 'Unknown action' })).to.equal(true);
	});
});
