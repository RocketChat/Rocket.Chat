import { StatsD } from 'node-dogstatsd';

const dogstatsd = new StatsD();

export default {
	timing(stat: string, time: number, tags?: string[]) {
		dogstatsd.timing(`RocketChat.${stat}`, time, undefined, tags);
	},
};
