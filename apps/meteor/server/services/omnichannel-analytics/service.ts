import { TZDate, tz } from '@date-fns/tz';
import { ServiceClassInternal } from '@rocket.chat/core-services';
import type {
	AgentOverviewDataOptions,
	AnalyticsOverviewDataOptions,
	ChartDataOptions,
	IOmnichannelAnalyticsService,
} from '@rocket.chat/core-services';
import { LivechatRooms } from '@rocket.chat/models';
import { addHours, format, isEqual, isValid, min } from 'date-fns';

import { callbacks } from '../../lib/callbacks';
import { i18n } from '../../lib/i18n';
import { getTimezone } from '../../lib/utils/lib/getTimezone';
import { AgentOverviewData } from './AgentData';
import { ChartData } from './ChartData';
import { serviceLogger } from './logger';
import { OverviewData } from './OverviewData';
import { dayIterator, parseDayRange } from './utils';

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
		// Compared by where the days start, as a day can have 23 or 25 hours when the clocks change.
		const { from: lastDay } = parseDayRange(tDate, tDate, timezone);
		if (isEqual(from, lastDay)) {
			// data for single day
			const formatHour = (date: Date) => format(new TZDate(date, timezone), 'ha');
			for (let gte = from; gte <= to; gte = addHours(gte, 1)) {
				const nextHour = addHours(gte, 1);
				data.dataLabels.push(`${formatHour(gte)}-${formatHour(nextHour)}`);

				const date = { gte, lte: min([new Date(nextHour.getTime() - 1), to]) };

				data.dataPoints.push(await this.chart.callAction(chartLabel, date, departmentId, extraQuery));
			}
		} else {
			// The dates of the reporting time zone, held as UTC days for the iterator.
			const toUtcDay = (date: Date) => new Date(format(date, 'yyyy-MM-dd', { in: tz(timezone) }));
			for (const day of dayIterator(toUtcDay(from), toUtcDay(lastDay))) {
				data.dataLabels.push(`${day.getUTCMonth() + 1}/${day.getUTCDate()}`);

				const isoDay = day.toISOString().slice(0, 10);
				const { from: gte, to: lte } = parseDayRange(isoDay, isoDay, timezone);

				data.dataPoints.push(await this.chart.callAction(chartLabel, { gte, lte }, departmentId, extraQuery));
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
