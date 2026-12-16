import type { EnrichedDownloads } from '@/types/enriched';
import type { Bilder, Downloads } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface DownloadsMaps {
  bilderMap: Map<string, Bilder>;
}

export function enrichDownloads(
  downloads: Downloads[],
  maps: DownloadsMaps
): EnrichedDownloads[] {
  return downloads.map(r => ({
    ...r,
    bildName: resolveDisplay(r.fields.bild, maps.bilderMap, 'bild_kennung'),
  }));
}
