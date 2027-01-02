export const getTopAgents = <T extends { label: string; value: number }>(data: T[], limit = 5): T[] =>
	[...data].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, limit);
