import { csv } from '../format/csv.mjs';

export const exportTasks = (service) => csv(service.list({ all: true }));
