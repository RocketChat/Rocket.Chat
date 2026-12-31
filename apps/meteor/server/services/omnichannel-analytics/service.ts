import { TZDate } from '@date-fns/tz';
import { ServiceClassInternal } from '@rocket.chat/core-services';
import type {
	AgentOverviewDataOptions,
	AnalyticsOverviewDataOptions,
	ChartDataOptions,
	IOmnichannelAnalyticsService,
} from '@rocket.chat/core-services';
import { LivechatRooms } from '@rocket.chat/models';
import { addHours, format, isValid } from 'date-fns';

import { callbacks } from '../../lib/callbacks';
import { i18n } from '../../lib/i18n';
import { getTimezone } from '../../lib/utils/lib/getTimezone';
import { AgentOverviewData } from './AgentData';
import { ChartData } from './ChartData';
import { serviceLogger } from './logger';
import { OverviewData } from './OverviewData';
import { DAY_IN_MS, dayIterator, parseDayRange } from './utils';

const HOURS_IN_DAY = 24;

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
		const { from, to } = parseDayRange(fDate, tDate, timezone);

		if (!isValid(from) || !isValid(to)) {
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
		const { from, to } = parseDayRange(fDate, tDate, timezone);
		const isSameDay = Math.abs(to.getTime() - from.getTime()) < DAY_IN_MS;

		if (!isValid(from) || !isValid(to)) {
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
			const formatHour = (date: Date) => format(new TZDate(date, timezone), 'ha');
			for (let index = 0; index < HOURS_IN_DAY; index++) {
				const gte = addHours(from, index);
				const lte = new Date(new Date(gte).setUTCMinutes(59, 59, 999));

				const labelDate = new Date();
				labelDate.setUTCHours(gte.getUTCHours());
				data.dataLabels.push(`${formatHour(labelDate)}-${formatHour(new Date(new Date(labelDate).setUTCMinutes(59, 59, 999)))}`);

				const date = { gte, lte };

				data.dataPoints.push(await this.chart.callAction(chartLabel, date, departmentId, extraQuery));
			}
		} else {
			for (const day of dayIterator(from, to)) {
				data.dataLabels.push(`${day.getUTCMonth() + 1}/${day.getUTCDate()}`);

				const date = {
					gte: day,
					lte: new Date(day.getTime() + DAY_IN_MS - 1),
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
		const { from, to } = parseDayRange(fDate, tDate, timezone);

		if (!isValid(from) || !isValid(to)) {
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
