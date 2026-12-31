declare module 'node-dogstatsd' {
	export class StatsD {
		timing(stat: string, time: number, sampleRate?: number, tags?: string[]): void;
	}
}
