import type { Downloads, Bilder } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface DownloadsDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Downloads;
  /** N:1-Ziel „Bilder": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  bilderList: Bilder[];
  /** Klick auf die Bilder-Relation → overlay.push auf dessen Detail. */
  onOpenBilder?: (record: Bilder) => void;
}

export function DownloadsDetails({
  record,
  bilderList,
  onOpenBilder,
}: DownloadsDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const bildTarget = bilderList.find(r => r.record_id === extractRecordId(record.fields.bild));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('downloads', 'person_vorname')} value={record.fields.person_vorname} format="text" />
        <RecordField label={fieldLabel('downloads', 'person_nachname')} value={record.fields.person_nachname} format="text" />
        <RecordField label={fieldLabel('downloads', 'download_zeitpunkt')} value={record.fields.download_zeitpunkt} format="datetime" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('downloads', 'bild')}
          name={bildTarget ? (displayNameOf('bilder', bildTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[bildTarget?.fields.ort].filter(Boolean).join(' · ') || undefined}
          onClick={bildTarget && onOpenBilder ? () => onOpenBilder!(bildTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.DOWNLOADS} recordId={record.record_id} readOnly={!perms.canWrite('downloads')} />
    </>
  );
}
