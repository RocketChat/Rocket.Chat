export abstract class BaseModelMock {
	findOneById<T, K extends keyof T>(this: { data: T }, id: K): T[K] {
		return this.data[id];
	}
}
