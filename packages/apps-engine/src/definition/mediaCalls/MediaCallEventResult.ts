import type { PassEventResult, PatchEventResult, PreventEventResult } from '../eventResult';
import type { MediaCallCreatePatch } from './IPreMediaCallCreatedContext';

export type MediaCallCreateEventResult = PassEventResult | PreventEventResult | PatchEventResult<MediaCallCreatePatch>;
