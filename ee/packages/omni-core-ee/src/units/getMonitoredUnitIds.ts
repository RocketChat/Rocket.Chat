import { LivechatUnitMonitors } from '@rocket.chat/models';

export function getMonitoredUnitIds(monitorId: string): Promise<string[]> {
	return LivechatUnitMonitors.findByMonitorId(monitorId)
		.map(({ unitId }) => unitId)
		.toArray();
}
