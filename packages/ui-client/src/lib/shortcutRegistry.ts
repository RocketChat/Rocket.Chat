import { Emitter } from '@rocket.chat/emitter';
import { createKeybindingsHandler } from 'tinykeys';

export type ShortcutScope = 'workspace' | 'conference' | 'global';

export type ShortcutEntry = {
	id: string;
	key: string;
	handler: (event: KeyboardEvent) => void;
	scope: ShortcutScope;
	label?: string;
	descriptionKey?: string;
	category?: string;
	ignoreInputs: boolean;
};

export type ShortcutSnapshot = {
	entries: ShortcutEntry[];
	activeScope: ShortcutScope;
};

const shouldIgnoreKeyStroke = (target: EventTarget | null): boolean => {
	if (!(target instanceof Element)) {
		return false;
	}

	if (target instanceof HTMLElement && target.isContentEditable) {
		return true;
	}

	const { tagName } = target;
	if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
		return true;
	}

	return target.closest('dialog[open]') !== null;
};

class ShortcutRegistry extends Emitter<{ update: void }> {
	private entries = new Map<string, ShortcutEntry>();

	private scopeStack: ShortcutScope[] = ['workspace'];

	private unbindTinykeys: (() => void) | null = null;

	private version = 0;

	private rebindScheduled = false;

	private snapshot: ShortcutSnapshot = { entries: [], activeScope: 'workspace' };

	get activeScope(): ShortcutScope {
		return this.scopeStack[this.scopeStack.length - 1];
	}

	registerShortcut(entry: Omit<ShortcutEntry, 'id'>): () => void {
		const id = `${entry.key}:${entry.scope}:${++this.version}`;
		this.entries.set(id, { ...entry, id });
		this.update();

		return () => {
			if (this.entries.delete(id)) {
				this.update();
			}
		};
	}

	pushScope(scope: ShortcutScope): () => void {
		this.scopeStack.push(scope);
		this.update();

		return () => {
			const index = this.scopeStack.lastIndexOf(scope);
			if (index > 0) {
				this.scopeStack.splice(index, 1);
				this.update();
			}
		};
	}

	getActiveShortcuts(): ShortcutEntry[] {
		return this.snapshot.entries.filter(({ scope }) => scope === this.activeScope || scope === 'global');
	}

	getSnapshot = (): ShortcutSnapshot => this.snapshot;

	subscribe = (onStoreChange: () => void): (() => void) => this.on('update', onStoreChange);

	private update(): void {
		this.snapshot = { entries: Array.from(this.entries.values()), activeScope: this.activeScope };
		this.scheduleRebind();
		this.emit('update');
	}

	private scheduleRebind(): void {
		if (this.rebindScheduled) {
			return;
		}
		this.rebindScheduled = true;
		queueMicrotask(() => {
			this.rebindScheduled = false;
			this.rebind();
		});
	}

	private rebind(): void {
		this.unbindTinykeys?.();
		this.unbindTinykeys = null;

		const active = this.getActiveShortcuts();
		const globalKeys = new Set(active.filter((e) => e.scope === 'global').map((e) => e.key));

		const bindings: Record<string, (event: KeyboardEvent) => void> = {};

		for (const entry of active) {
			if (entry.scope !== 'global' && globalKeys.has(entry.key)) {
				continue;
			}
			const previous = bindings[entry.key];
			bindings[entry.key] = (event) => {
				previous?.(event);
				if (event.isComposing) {
					return;
				}
				if (entry.ignoreInputs && shouldIgnoreKeyStroke(event.target)) {
					return;
				}
				entry.handler(event);
			};
		}

		if (Object.keys(bindings).length > 0) {
			const listener = createKeybindingsHandler(bindings, { ignore: () => false });
			window.addEventListener('keydown', listener);
			this.unbindTinykeys = () => window.removeEventListener('keydown', listener);
		}
	}
}

export const shortcutRegistry = new ShortcutRegistry();
