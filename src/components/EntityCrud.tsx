/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'bilder'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.bilder.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.bilder.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.bilder.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.bilder              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   bilder: bild_datei, bild_kennung, beschreibung, ort, aufnahmedatum  ·  ← downloads (list + contextual +)
 *   downloads: bild, person_vorname, person_nachname, download_zeitpunkt  ·  → bilder
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Bilder, Downloads } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichDownloads } from '@/lib/enrich';
import type { EnrichedDownloads } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { BilderDialog, type BilderDialogDefaults } from '@/components/dialogs/BilderDialog';
import { BilderDetails } from '@/components/details/BilderDetails';
import { DownloadsDialog, type DownloadsDialogDefaults } from '@/components/dialogs/DownloadsDialog';
import { DownloadsDetails } from '@/components/details/DownloadsDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'bilder'; record: Bilder }
  | { type: 'downloads'; record: EnrichedDownloads };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  bilder: EntityCrudApi<Bilder, BilderDialogDefaults>;
  downloads: EntityCrudApi<Downloads, DownloadsDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { bilder: Bilder[]; downloads: EnrichedDownloads[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [bilderDialog, setBilderDialog] = useState<{ defaults?: BilderDialogDefaults; editing?: Bilder } | null>(null);
  const [downloadsDialog, setDownloadsDialog] = useState<{ defaults?: DownloadsDialogDefaults; editing?: Downloads } | null>(null);
  const enrichedDownloads = useMemo(() => enrichDownloads(data.downloads, { bilderMap: data.bilderMap }), [data.downloads, data.bilderMap]);

  function detailBilder(record: Bilder, push = false) {
    const item: OverlayItem = { type: 'bilder', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitBilder(fields: Bilder['fields']) {
    const editing = bilderDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setBilder(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateBilderEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('bilder')} — ${t('crud_updated')}`, async () => {
        data.setBilder(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateBilderEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('bilder', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createBilderEntry(fields);
      undoToast(`${appLabel('bilder')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('bilder', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailDownloads(record: Downloads, push = false) {
    const rec = enrichedDownloads.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'downloads', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitDownloads(fields: Downloads['fields']) {
    const editing = downloadsDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setDownloads(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateDownload(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('downloads')} — ${t('crud_updated')}`, async () => {
        data.setDownloads(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateDownload(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('downloads', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createDownload(fields);
      undoToast(`${appLabel('downloads')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('downloads', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <BilderDialog
        open={bilderDialog !== null}
        onClose={() => setBilderDialog(null)}
        onSubmit={submitBilder}
        defaultValues={bilderDialog?.defaults}
        recordId={bilderDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Bilder']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Bilder']}
      />
      <DownloadsDialog
        open={downloadsDialog !== null}
        onClose={() => setDownloadsDialog(null)}
        onSubmit={submitDownloads}
        defaultValues={downloadsDialog?.defaults}
        recordId={downloadsDialog?.editing?.record_id}
        bilderList={data.bilder}
        enablePhotoScan={AI_PHOTO_SCAN['Downloads']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Downloads']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'bilder') {
            return (
              <>
                <RecordHeader title={displayNameOf('bilder', top.record.fields as Record<string, unknown>) || appLabel('bilder')} subtitle={top.record.fields.aufnahmedatum ? formatDate(top.record.fields.aufnahmedatum) : undefined} />
                <BilderDetails
                  record={top.record}
                  downloadsList={data.downloads}
                  onOpenDownloads={(r) => detailDownloads(r, true)}
                  onAddDownloads={perms.canWrite('downloads') ? () => setDownloadsDialog({ defaults: { bild: createRecordUrl(APP_IDS.BILDER, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'downloads') {
            return (
              <>
                <RecordHeader title={displayNameOf('downloads', top.record.fields as Record<string, unknown>) || appLabel('downloads')} subtitle={top.record.fields.download_zeitpunkt ? formatDate(top.record.fields.download_zeitpunkt) : undefined} />
                <DownloadsDetails
                  record={top.record}
                  bilderList={data.bilder}
                  onOpenBilder={(r) => detailBilder(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'bilder') return perms.canWrite('bilder');
          if (top.type === 'downloads') return perms.canWrite('downloads');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'bilder') setBilderDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'downloads') setDownloadsDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    bilder: {
      openCreate: (defaults?: BilderDialogDefaults) => (perms.canWrite('bilder') ? setBilderDialog({ defaults }) : refuse()),
      openEdit: (record: Bilder) => (perms.canWrite('bilder') ? setBilderDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Bilder) => detailBilder(record, false),
      canWrite: perms.canWrite('bilder'),
    },
    downloads: {
      openCreate: (defaults?: DownloadsDialogDefaults) => (perms.canWrite('downloads') ? setDownloadsDialog({ defaults }) : refuse()),
      openEdit: (record: Downloads) => (perms.canWrite('downloads') ? setDownloadsDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Downloads) => detailDownloads(record, false),
      canWrite: perms.canWrite('downloads'),
    },
    enriched: { bilder: data.bilder, downloads: enrichedDownloads },
  };
}
