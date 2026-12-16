import type { Downloads } from './app';

export type EnrichedDownloads = Downloads & {
  bildName: string;
};
