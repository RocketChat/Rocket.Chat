declare module 'cron' {
	export declare class CronTime {
		constructor(source: string | Date | Moment, zone?: string, utcOffset?: string | number);

		_getNextDateFrom(date: Date, zone?: string | null): { valueOf(): number };
	}
}
