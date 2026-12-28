import type { ILivechatAgent, IMethodConnection } from '@rocket.chat/core-typings';
import { ILivechatAgentStatus, UserStatus } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { LivechatAgentActivity, Sessions, Users } from '@rocket.chat/models';
import moment from 'moment';

import { callbacks } from '../../callbacks';
import { reportException } from '../../error-handler/reportException';
import { SystemLogger } from '../../logger/system';
import { getMethodConnection } from '../../realtime/methodConnection';
import { lifecycle } from '../../realtime/sessions';

const formatDate = (dateTime = new Date()): { date: number } => ({
	date: parseInt(moment(dateTime).format('YYYYMMDD')),
});

export class LivechatAgentActivityMonitor {
	private _started: boolean;

	private _name: string;

	private scheduler = cronJobs;

	constructor() {
		this._started = false;
		this._handleAgentStatusChanged = this._handleAgentStatusChanged.bind(this);
		this._handleUserStatusLivechatChanged = this._handleUserStatusLivechatChanged.bind(this);
		this._updateActiveSessions = this._updateActiveSessions.bind(this);
		this._name = 'Livechat Agent Activity Monitor';
	}

	async start(): Promise<void> {
		await this._setupListeners();
	}

	async stop(): Promise<void> {
		if (!this.isRunning()) {
			return;
		}

		await this.scheduler.remove(this._name);

		this._started = false;
	}

	isRunning(): boolean {
		return this._started;
	}

	async _setupListeners(): Promise<void> {
		if (this.isRunning()) {
			return;
		}
		await this._startMonitoring();

		// TODO use service event socket.connected instead
		lifecycle.on('connected', (session) =>
			this._handleConnection(getMethodConnection(session)).catch((err) => {
				SystemLogger.error({ msg: 'Exception in connected callback', err });
				reportException('Exception in connected callback', err);
			}),
		);
		callbacks.add('livechat.agentStatusChanged', this._handleAgentStatusChanged);
		callbacks.add('livechat.setUserStatusLivechat', (...args) => {
			return this._handleUserStatusLivechatChanged(...args);
		});
		this._started = true;
	}

	async _startMonitoring(): Promise<void> {
		await this.scheduler.add(this._name, '0 0 * * *', () => this._updateActiveSessions());
	}

	async _updateActiveSessions(): Promise<void> {
		const openLivechatAgentSessions = LivechatAgentActivity.findOpenSessions();

		const today = moment(new Date());
		const startedAt = new Date(today.year(), today.month(), today.date());
		for await (const session of openLivechatAgentSessions) {
			const startDate = moment(session.lastStartedAt);
			const stoppedAt = new Date(startDate.year(), startDate.month(), startDate.date(), 23, 59, 59);
			const data = { ...formatDate(startDate.toDate()), agentId: session.agentId };
			const availableTime = moment(stoppedAt).diff(moment(new Date(session.lastStartedAt)), 'seconds');

			await Promise.all([
				LivechatAgentActivity.updateLastStoppedAt({ ...data, availableTime, lastStoppedAt: stoppedAt }),
				LivechatAgentActivity.updateServiceHistory({ ...data, serviceHistory: { startedAt: session.lastStartedAt, stoppedAt } }),
			]);
			await this._createOrUpdateSession(session.agentId, startedAt);
		}
	}

	async _handleConnection(connection: IMethodConnection): Promise<void> {
		if (!this.isRunning()) {
			return;
		}

		const session = await Sessions.findOneBySessionId(connection.id);
		if (!session) {
			return;
		}
		const user = await Users.findOneById<Pick<ILivechatAgent, '_id' | 'statusLivechat' | 'status'>>(session.userId, {
			projection: { _id: 1, status: 1, statusLivechat: 1 },
		});
		if (user && user.status !== UserStatus.OFFLINE && user.statusLivechat === ILivechatAgentStatus.AVAILABLE) {
			await this._createOrUpdateSession(user._id);
		}
		connection.onClose(() => {
			if (session) {
				void this._updateSessionWhenAgentStop(session.userId);
			}
		});
	}

	async _handleAgentStatusChanged({ userId, status }: { userId: string; status: string }) {
		if (!this.isRunning()) {
			return;
		}

		const user = await Users.findOneById<Pick<ILivechatAgent, '_id' | 'statusLivechat'>>(userId, { projection: { statusLivechat: 1 } });
		if (user?.statusLivechat !== ILivechatAgentStatus.AVAILABLE) {
			return;
		}

		if (status !== 'offline') {
			await this._createOrUpdateSession(userId);
		} else {
			await this._updateSessionWhenAgentStop(userId);
		}
	}

	async _handleUserStatusLivechatChanged({ userId, status }: { userId: string; status: string }): Promise<void> {
		if (!this.isRunning()) {
			return;
		}

		const user = await Users.findOneById<Pick<ILivechatAgent, '_id' | 'status'>>(userId, { projection: { status: 1 } });
		if (user?.status === UserStatus.OFFLINE) {
			return;
		}

		if (status === 'available') {
			await this._createOrUpdateSession(userId);
		}
		if (status === 'not-available') {
			await this._updateSessionWhenAgentStop(userId);
		}
	}

	async _createOrUpdateSession(userId: string, lastStartedAt?: Date): Promise<void> {
		const data = { ...formatDate(lastStartedAt), agentId: userId, lastStartedAt };
		await LivechatAgentActivity.createOrUpdate(data);
	}

	async _updateSessionWhenAgentStop(agentId: string): Promise<void> {
		const { date } = formatDate();

		const livechatSession = await LivechatAgentActivity.findOneByAgendIdAndDate(agentId, date);
		if (!livechatSession) {
			return;
		}

		const stoppedAt = new Date();
		const availableTime = moment(stoppedAt).diff(moment(new Date(livechatSession.lastStartedAt)), 'seconds');

		await Promise.all([
			LivechatAgentActivity.updateLastStoppedAt({ agentId, date, availableTime, lastStoppedAt: stoppedAt }),
			LivechatAgentActivity.updateServiceHistory({
				agentId,
				date,
				serviceHistory: { startedAt: livechatSession.lastStartedAt, stoppedAt },
			}),
		]);
	}
}
