import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import XmppSecurityEventsTable from './XmppSecurityEventsTable';

const refusal = {
	_id: 'event-1',
	t: 'xmpp.room.join.refused',
	ts: '2026-12-07T10:00:00.000Z',
	actor: { type: 'system', reason: 'xmpp-server' },
	data: [
		{ key: 'room', value: { _id: 'rid', name: 'ops' } },
		{ key: 'occupant', value: 'alice@allied.example/laptop' },
		{ key: 'refusal', value: 'not-cleared' },
	],
};

const renderTable = (getEvents: jest.Mock) =>
	render(<XmppSecurityEventsTable />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/v1/audit.xmpp', getEvents)
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});

describe('XmppSecurityEventsTable', () => {
	it('shows each event with its time, type, peer domain, room, outcome and details', async () => {
		renderTable(jest.fn(async () => ({ events: [refusal], count: 1, offset: 0, total: 1 })));

		expect(await screen.findByRole('cell', { name: 'XMPP_Security_Event_Room_Join_Refused' })).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: 'allied.example' })).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: 'ops' })).toBeInTheDocument();
		expect(screen.getByRole('cell', { name: 'XMPP_Security_Event_Outcome_Refused' })).toBeInTheDocument();
		expect(
			screen.getByRole('cell', { name: 'XMPP_Security_Event_Join_Refused_Not_Cleared · alice@allied.example/laptop' }),
		).toBeInTheDocument();
		expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
			'Time',
			'XMPP_Security_Event',
			'XMPP_Security_Event_Peer_Domain',
			'Room',
			'XMPP_Security_Event_Outcome',
			'Details',
		]);
	});

	it("reads today's events of every type by default, and narrows them to the domain typed", async () => {
		const getEvents = jest.fn(async (_params: unknown) => ({ events: [], count: 0, offset: 0, total: 0 }));
		renderTable(getEvents);

		await waitFor(() => expect(getEvents).toHaveBeenCalled());
		const [firstQuery] = getEvents.mock.calls[0] as [Record<string, unknown>];
		expect(firstQuery).not.toHaveProperty('type');
		expect(firstQuery).not.toHaveProperty('domain');
		expect(new Date(firstQuery.start as string).getDate()).toBe(new Date().getDate());

		await userEvent.type(screen.getByRole('textbox', { name: 'XMPP_Security_Events_Search_Domain' }), 'allied');

		await waitFor(() => expect(getEvents).toHaveBeenLastCalledWith(expect.objectContaining({ domain: 'allied' })));
	});

	it('names every filter for assistive technology', () => {
		renderTable(jest.fn(async () => ({ events: [], count: 0, offset: 0, total: 0 })));

		expect(screen.getByRole('textbox', { name: 'XMPP_Security_Events_Search_Domain' })).toBeInTheDocument();
		expect(screen.getByLabelText('Start_Date')).toBeInTheDocument();
		expect(screen.getByLabelText('End_Date')).toBeInTheDocument();
		expect(screen.getAllByLabelText('XMPP_Security_Event').length).toBeGreaterThan(0);
	});

	it('says when no event matches', async () => {
		renderTable(jest.fn(async () => ({ events: [], count: 0, offset: 0, total: 0 })));

		expect(await screen.findByText('XMPP_Security_Events_Empty')).toBeInTheDocument();
	});

	it('offers a retry when the events cannot be read', async () => {
		const getEvents = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ events: [refusal], count: 1, offset: 0, total: 1 });
		renderTable(getEvents);

		await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('cell', { name: 'ops' })).toBeInTheDocument();
	});
});
