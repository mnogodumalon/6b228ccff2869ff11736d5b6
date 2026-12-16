import type { Bilder, Downloads } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface BilderDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Bilder;
  /** 1:N „Downloads" (bild): VOLLE Liste — der Block filtert auf diesen Record. */
  downloadsList: Downloads[];
  /** Zeilen-Klick → overlay.push auf das Downloads-Detail (nie der Edit-Dialog). */
  onOpenDownloads: (record: Downloads) => void;
  /** Kontextuelles „+": öffnet den Downloads-Dialog mit diesem Record vorgesetzt. */
  onAddDownloads?: () => void;
}

export function BilderDetails({
  record,
  downloadsList,
  onOpenDownloads,
  onAddDownloads,
}: BilderDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('bilder', 'bild_datei')} className="md:col-span-2">
          {record.fields.bild_datei ? (
            <MediaThumbnail src={record.fields.bild_datei as string} fit="contain" className="max-h-64 w-full rounded-lg" />
          ) : '—'}
        </RecordField>
        <RecordField label={fieldLabel('bilder', 'bild_kennung')} value={record.fields.bild_kennung} format="text" />
        <RecordField label={fieldLabel('bilder', 'beschreibung')} value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('bilder', 'ort')} value={record.fields.ort} format="text" />
        <RecordField label={fieldLabel('bilder', 'aufnahmedatum')} value={record.fields.aufnahmedatum} format="date" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('downloads')}
        items={downloadsList.filter(r => extractRecordId(r.fields.bild) === record.record_id)}
        map={r => ({ name: displayNameOf('downloads', r.fields as Record<string, unknown>) || appLabel('downloads'), meta: displayPart(r.fields.download_zeitpunkt) })}
        onOpen={onOpenDownloads}
        onAdd={onAddDownloads}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.BILDER} recordId={record.record_id} readOnly={!perms.canWrite('bilder')} />
    </>
  );
}
