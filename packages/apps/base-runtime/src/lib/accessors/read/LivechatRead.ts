import type { ILivechatRead } from '@rocket.chat/apps-engine/definition/accessors/ILivechatRead';
import type { IDepartment } from '@rocket.chat/apps-engine/definition/livechat';
import type { ILivechatRoom } from '@rocket.chat/apps-engine/definition/livechat/ILivechatRoom';
import type { IVisitor } from '@rocket.chat/apps-engine/definition/livechat/IVisitor';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';

import type { HostClient } from '../../host';

export class LivechatRead implements ILivechatRead {
	constructor(private readonly host: HostClient) {}

	/**
	 * @deprecated please use the `isOnlineAsync` method instead.
	 * In the next major, this method will be `async`
	 *
	 * NOTE: this really returns a Promise - the declared `boolean` comes from
	 * `ILivechatRead`, which cannot change before that major. Calls of the form
	 * `read.getLivechatReader().isOnline(...)` are rewritten to `await` it at load time by
	 * `fixLivechatIsOnlineCalls` (see `lib/ast/operations.ts`, reached via
	 * `sanitizeDeprecatedUsage`). A stored reference (`const r = read.getLivechatReader()`)
	 * is not rewritten and will observe the raw Promise.
	 */
	public isOnline(departmentId?: string): boolean {
		console.warn(
			"The `LivechatRead.isOnline` method is deprecated and won't behave as intended. Please use `LivechatRead.isOnlineAsync` instead",
		);

		return this.host.request('livechat.isOnline', { departmentId }) as unknown as boolean;
	}

	public isOnlineAsync(departmentId?: string): Promise<boolean> {
		return this.host.request('livechat.isOnlineAsync', { departmentId });
	}

	public getDepartmentsEnabledWithAgents(): Promise<Array<IDepartment>> {
		return this.host.request('livechat.findDepartmentsEnabledWithAgents', {});
	}

	public getLivechatRooms(visitor: IVisitor, departmentId?: string): Promise<Array<ILivechatRoom>> {
		return this.host.request('livechat.findRooms', { visitor, departmentId });
	}

	public getLivechatTotalOpenRoomsByAgentId(agentId: string): Promise<number> {
		return this.host.request('livechat.countOpenRoomsByAgentId', { agentId });
	}

	public getLivechatOpenRoomsByAgentId(agentId: string): Promise<Array<ILivechatRoom>> {
		return this.host.request('livechat.findOpenRoomsByAgentId', { agentId });
	}

	/**
	 * @deprecated This method does not adhere to the conversion practices applied
	 * elsewhere in the Apps-Engine and will be removed in the next major version.
	 * Prefer the alternative methods to fetch visitors.
	 */
	public getLivechatVisitors(query: object): Promise<Array<IVisitor>> {
		return this.host.request('livechat.findVisitors', { query });
	}

	public getLivechatVisitorById(id: string): Promise<IVisitor | undefined> {
		return this.host.request('livechat.findVisitorById', { id });
	}

	public getLivechatVisitorByEmail(email: string): Promise<IVisitor | undefined> {
		return this.host.request('livechat.findVisitorByEmail', { email });
	}

	public getLivechatVisitorByToken(token: string): Promise<IVisitor | undefined> {
		return this.host.request('livechat.findVisitorByToken', { token });
	}

	public getLivechatVisitorByPhoneNumber(phoneNumber: string): Promise<IVisitor | undefined> {
		return this.host.request('livechat.findVisitorByPhoneNumber', { phoneNumber });
	}

	public getLivechatDepartmentByIdOrName(value: string): Promise<IDepartment | undefined> {
		return this.host.request('livechat.findDepartmentByIdOrName', { value });
	}

	public _fetchLivechatRoomMessages(roomId: string): Promise<Array<IMessage>> {
		return this.host.request('livechat.fetchLivechatRoomMessages', { roomId });
	}
}
