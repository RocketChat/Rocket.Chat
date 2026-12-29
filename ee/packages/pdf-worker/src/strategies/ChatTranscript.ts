import { TZDate } from '@date-fns/tz';
import { momentFormatToDateFns } from '@rocket.chat/tools';
import { format, isSameDay } from 'date-fns';
import type { i18n } from 'i18next';

import exportChatTranscript from '../templates/ChatTranscript/index.js';
import type { ChatTranscriptData, PDFMessage } from '../types/ChatTranscriptData.js';
import type { IStrategy } from '../types/IStrategy.js';
import type { MessageData, WorkerData } from '../types/WorkerData.js';

const toZone = (date: Date | string | undefined, timezone: string): TZDate => new TZDate(new Date(date ?? Date.now()), timezone);

const formatInZone = (date: Date | string | undefined, momentFormat: string, timezone: string): string =>
	format(toZone(date, timezone), momentFormatToDateFns(momentFormat) || "yyyy-MM-dd'T'HH:mm:ssxxx", {
		useAdditionalWeekYearTokens: true,
		useAdditionalDayOfYearTokens: true,
	});

export class ChatTranscript implements IStrategy {
	private isNewDay(current: MessageData, previous: MessageData | undefined, timezone: string): boolean {
		return !previous || !isSameDay(toZone(current.ts, timezone), toZone(previous.ts, timezone));
	}

	private parserMessages(messages: MessageData[], dateFormat: string, timeAndDateFormat: string, timezone: string): PDFMessage[] {
		return messages.map((message, index, arr): PDFMessage => {
			const previousMessage = arr[index - 1];
			const { ts, quotes, requestData, webRtcCallEndTs, ...rest } = message;
			const isDivider = this.isNewDay(message, previousMessage, timezone);

			const formattedTs = formatInZone(ts, timeAndDateFormat, timezone);
			const formattedQuotes = quotes?.map((quote) => ({
				...quote,
				ts: formatInZone(quote.ts, timeAndDateFormat, timezone),
			}));
			const formattedRequestData = requestData
				? {
						...requestData,
						visitor: requestData.visitor
							? {
									...requestData.visitor,
									ts: formatInZone(requestData.visitor.ts, timeAndDateFormat, timezone),
									lastChat: requestData.visitor.lastChat
										? {
												...requestData.visitor.lastChat,
												ts: formatInZone(requestData.visitor.lastChat.ts, timeAndDateFormat, timezone),
											}
										: undefined,
									lastAgent: requestData.visitor.lastAgent
										? {
												...requestData.visitor.lastAgent,
												ts: formatInZone(requestData.visitor.lastAgent.ts, timeAndDateFormat, timezone),
											}
										: undefined,
									externalIds: requestData.visitor.externalIds?.map((ext) => ({
										...ext,
										metadata: ext.metadata ? Object.fromEntries(Object.entries(ext.metadata).map(([key]) => [key, null])) : undefined,
									})),
									livechatData: requestData.visitor.livechatData
										? Object.fromEntries(Object.entries(requestData.visitor.livechatData).map(([key]) => [key, null]))
										: undefined,
									_updatedAt: requestData.visitor._updatedAt
										? formatInZone(requestData.visitor._updatedAt, timeAndDateFormat, timezone)
										: '',
								}
							: undefined,
					}
				: undefined;
			const formattedWebRtcCallEndTs = webRtcCallEndTs ? formatInZone(webRtcCallEndTs, timeAndDateFormat, timezone) : undefined;

			return {
				...rest,
				ts: formattedTs,
				quotes: formattedQuotes,
				requestData: formattedRequestData,
				webRtcCallEndTs: formattedWebRtcCallEndTs,
				...(isDivider && { divider: formatInZone(ts, dateFormat, timezone) }),
			};
		});
	}

	private isChatTranscriptData = (data: unknown): data is ChatTranscriptData => {
		return (
			typeof data === 'object' &&
			data !== null &&
			'header' in data &&
			'messages' in data &&
			'i18n' in data &&
			typeof data.header === 'object' &&
			data.header !== null &&
			'agent' in data.header &&
			'visitor' in data.header &&
			'siteName' in data.header &&
			'date' in data.header &&
			'time' in data.header
		);
	};

	renderTemplate(data: ChatTranscriptData): Promise<NodeJS.ReadableStream> {
		if (!this.isChatTranscriptData(data)) {
			throw new Error('Invalid data');
		}
		return exportChatTranscript(data);
	}

	parseTemplateData(data: WorkerData, i18n: i18n): ChatTranscriptData {
		return {
			header: {
				visitor: data.visitor,
				agent: data.agent,
				siteName: data.siteName,
				date: `${formatInZone(data.closedAt, String(data.dateFormat), data.timezone)}`,
				time: `${formatInZone(data.closedAt, 'H:mm:ss', data.timezone)} ${data.timezone}`,
			},
			messages: this.parserMessages(data.messages, data.dateFormat, data.timeAndDateFormat, data.timezone),
			i18n,
		};
	}
}
