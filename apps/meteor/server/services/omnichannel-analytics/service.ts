import { ServiceClassInternal } from '@rocket.chat/core-services';
import type {
	AgentOverviewDataOptions,
	AnalyticsOverviewDataOptions,
	ChartDataOptions,
	IOmnichannelAnalyticsService,
} from '@rocket.chat/core-services';
import { LivechatRooms } from '@rocket.chat/models';
import moment from 'moment-timezone';

import { callbacks } from '../../lib/callbacks';
import { i18n } from '../../lib/i18n';
import { getTimezone } from '../../lib/utils/lib/getTimezone';
import { AgentOverviewData } from './AgentData';
import { ChartData } from './ChartData';
import { serviceLogger } from './logger';
import { OverviewData } from './OverviewData';
import { dayIterator, getDayRange } from './utils';

// TODO: move EE analytics to this service & remove callback usage
export class OmnichannelAnalyticsService extends ServiceClassInternal implements IOmnichannelAnalyticsService {
	protected name = 'omnichannel-analytics';

	readonly overview: OverviewData;

	readonly chart: ChartData;

	readonly agentOverview: AgentOverviewData;

	constructor() {
		super();
		this.overview = new OverviewData(LivechatRooms);
		this.chart = new ChartData(LivechatRooms);
		this.agentOverview = new AgentOverviewData(LivechatRooms);
	}

	async getAgentOverviewData(options: AgentOverviewDataOptions) {
		const { departmentId, utcOffset, daterange: { from: fDate, to: tDate } = {}, chartOptions: { name } = {}, executedBy } = options;
		const timezone = getTimezone({ utcOffset });
		const from = moment
			.tz(fDate || '', 'YYYY-MM-DD', timezone)
			.startOf('day')
			.utc();
		const to = moment
			.tz(tDate || '', 'YYYY-MM-DD', timezone)
			.endOf('day')
			.utc();

		if (!moment(from).isValid() || !moment(to).isValid()) {
			serviceLogger.error('AgentOverview -> Invalid dates');
			return;
		}

		if (!this.agentOverview.isActionAllowed(name)) {
			serviceLogger.error({ msg: 'AgentOverview action is not valid', name });
			return;
		}

		const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: executedBy });
		return this.agentOverview.callAction(name, from, to, departmentId, extraQuery);
	}

	async getAnalyticsChartData(options: ChartDataOptions) {
		const {
			utcOffset,
			departmentId,
			daterange: { from: fDate, to: tDate } = {},
			chartOptions: { name: chartLabel },
			executedBy,
		} = options;

		// Check if function exists, prevent server error in case property altered
		if (!this.chart.isActionAllowed(chartLabel)) {
			serviceLogger.error({ msg: 'ChartData action is not valid', chartLabel });
			return;
		}

		const timezone = getTimezone({ utcOffset });
		const from = moment.tz(fDate || '', 'YYYY-MM-DD', timezone).startOf('day');
		const to = moment.tz(tDate || '', 'YYYY-MM-DD', timezone).endOf('day');
		const isSameDay = from.diff(to, 'days') === 0;

		if (!moment(from).isValid() || !moment(to).isValid()) {
			serviceLogger.error('ChartData -> Invalid dates');
			return;
		}

		const data: {
			chartLabel: string;
			dataLabels: string[];
			dataPoints: number[];
		} = {
			chartLabel,
			dataLabels: [],
			dataPoints: [],
		};

		const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: executedBy });
		if (isSameDay) {
			// data for single day
			const { start, end } = getDayRange(from, timezone);
			for (const hour = start.clone(); hour.isBefore(end); hour.add(1, 'hour')) {
				const nextHour = hour.clone().add(1, 'hour');
				data.dataLabels.push(`${hour.format('hA')}-${nextHour.format('hA')}`);

				const date = {
					gte: hour.toDate(),
					lte: moment.min(nextHour.subtract(1, 'millisecond'), end).toDate(),
				};

				data.dataPoints.push(await this.chart.callAction(chartLabel, date, departmentId, extraQuery));
			}
		} else {
			for await (const day of dayIterator(moment.utc(from.format('YYYY-MM-DD')), moment.utc(to.format('YYYY-MM-DD')))) {
				data.dataLabels.push(day.format('M/D'));

				const { start, end } = getDayRange(day, timezone);
				const date = {
					gte: start.toDate(),
					lte: end.toDate(),
				};

				data.dataPoints.push(await this.chart.callAction(chartLabel, date, departmentId, extraQuery));
			}
		}

		return data;
	}

	async getAnalyticsOverviewData(options: AnalyticsOverviewDataOptions) {
		const {
			departmentId,
			utcOffset = 0,
			language,
			daterange: { from: fDate, to: tDate } = {},
			analyticsOptions: { name } = {},
			executedBy,
		} = options;
		const timezone = getTimezone({ utcOffset });
		const from = moment
			.tz(fDate || '', 'YYYY-MM-DD', timezone)
			.startOf('day')
			.utc();
		const to = moment
			.tz(tDate || '', 'YYYY-MM-DD', timezone)
			.endOf('day')
			.utc();

		if (!moment(from).isValid() || !moment(to).isValid()) {
			serviceLogger.error('OverviewData -> Invalid dates');
			return;
		}

		if (!this.overview.isActionAllowed(name)) {
			serviceLogger.error({ msg: 'OverviewData action is not valid', name });
			return;
		}

		const t = i18n.getFixedT(language);

		const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: executedBy });
		return this.overview.callAction(name, from, to, departmentId, timezone, t, extraQuery);
	}
}
