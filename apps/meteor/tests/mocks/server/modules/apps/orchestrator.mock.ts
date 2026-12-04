export class AppServerOrchestratorMock<T extends object> {
	constructor(private readonly converters: T) {}

	getConverters() {
		return { get: <K extends keyof T>(key: K) => this.converters[key] };
	}
}
