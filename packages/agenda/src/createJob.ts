import type { Agenda } from './Agenda.js';
import type { IJob } from './definition/IJob.js';
import { Job } from './Job.js';

export const createJob = (agenda: Agenda, jobData: IJob): Job => {
	return new Job({ agenda, ...jobData });
};
