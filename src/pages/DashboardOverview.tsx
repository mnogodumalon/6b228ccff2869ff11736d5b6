import { useMemo, useState } from 'react';
import { IconDownload, IconPhotoPlus, IconPhoto, IconSearch, IconMapPin, IconFileDescription, IconExternalLink } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { Input } from '@/components/ui/input';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { useClock, gruss } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { appLabel, tx } from '@/i18n';

type Filter = 'all' | 'ohneBeschreibung' | 'ohneOrt';
const PAGE = 24;

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { bilder, downloads } = data;
  const crud = useEntityCrud(data);
  const enrichedDownloads = crud.enriched.downloads;
  const clock = useClock();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);

  const sortedBilder = useMemo(
    () => [...bilder].sort((a, b) => (b.createdat || '').localeCompare(a.createdat || '')),
    [bilder],
  );
  const sortedDownloads = useMemo(
    () => [...enrichedDownloads].sort((a, b) => (b.fields.download_zeitpunkt ?? b.createdat ?? '').localeCompare(a.fields.download_zeitpunkt ?? a.createdat ?? '')),
    [enrichedDownloads],
  );
  const ohneBeschreibung = useMemo(() => sortedBilder.filter(b => !b.fields.beschreibung?.trim()), [sortedBilder]);
  const ohneOrt = useMemo(() => sortedBilder.filter(b => !b.fields.ort?.trim()), [sortedBilder]);

  const nachOrt = useMemo(() => {
    const map = new Map<string, typeof sortedBilder>();
    for (const b of sortedBilder) {
      const ort = b.fields.ort?.trim() ?? '';
      map.set(ort, [...(map.get(ort) ?? []), b]);
    }
    return [...map.entries()].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0])));
  }, [sortedBilder]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedBilder.filter(b => {
      if (filter === 'ohneBeschreibung' && b.fields.beschreibung?.trim()) return false;
      if (filter === 'ohneOrt' && b.fields.ort?.trim()) return false;
      if (!q) return true;
      return [b.fields.bild_kennung, b.fields.beschreibung, b.fields.ort]
        .some(v => v?.toLowerCase().includes(q));
    });
  }, [sortedBilder, query, filter]);

  const lastDl = sortedDownloads[0];
  const lastName = lastDl ? `${lastDl.fields.person_vorname ?? ''} ${lastDl.fields.person_nachname ?? ''}`.trim() : '';
  const contextLine = bilder.length === 0
    ? tx('Noch keine Bilder — lade das erste hoch.')
    : lastDl && lastName
      ? tx`${lastName} hat zuletzt „${lastDl.bildName || '—'}“ heruntergeladen.`
      : tx`Noch wurde kein Bild heruntergeladen — ${countOf('bilder', bilder.length, appLabel('bilder'))} warten auf dich.`;

  const linkCls = 'inline-flex items-center justify-center gap-2 min-h-10 rounded-lg px-4 text-sm font-medium transition-colors';

  const openBild = (id: string) => {
    const r = bilder.find(b => b.record_id === id);
    if (r) crud.bilder.openDetail(r);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{contextLine}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#/intents/bilder-erfassen" className={`${linkCls} bg-primary text-primary-foreground hover:bg-primary/90`}>
            <IconPhotoPlus size={16} className="shrink-0" />{tx('Bilder erfassen')}
          </a>
          <a href="#/intents/bild-herunterladen" className={`${linkCls} border border-border bg-card hover:bg-muted`}>
            <IconDownload size={16} className="shrink-0" />{tx('Bild herunterladen')}
          </a>
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={bilder.length === 0 ? (
          <HeroBanner
            tone="warning"
            icon={<IconPhoto size={48} />}
            action={{ label: tx('Erstes Bild erfassen'), onClick: () => { window.location.hash = '#/intents/bilder-erfassen'; } }}
          >
            {tx('Deine Bildverwaltung ist noch leer. Fotografiere oder lade das erste Bild hoch.')}
          </HeroBanner>
        ) : undefined}
        kpis={bilder.length > 0 ? (
          <StatStrip>
            <StatStripItem
              title={tx('Ohne Beschreibung')}
              value={ohneBeschreibung.length}
              icon={<IconFileDescription size={18} className="text-muted-foreground" />}
              tone={ohneBeschreibung.length > 0 ? 'warning' : 'default'}
              onClick={() => { setFilter(f => f === 'ohneBeschreibung' ? 'all' : 'ohneBeschreibung'); setShown(PAGE); }}
              active={filter === 'ohneBeschreibung'}
            />
            <StatStripItem
              title={tx('Ohne Ort')}
              value={ohneOrt.length}
              icon={<IconMapPin size={18} className="text-muted-foreground" />}
              onClick={() => { setFilter(f => f === 'ohneOrt' ? 'all' : 'ohneOrt'); setShown(PAGE); }}
              active={filter === 'ohneOrt'}
            />
          </StatStrip>
        ) : undefined}
        primary={
          <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border">
              <h2 className="font-semibold">{tx('Neueste Bilder')} <span className="text-muted-foreground font-normal text-sm">({visible.length})</span></h2>
              <div className="relative w-full sm:w-72">
                <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={e => { setQuery(e.target.value); setShown(PAGE); }}
                  placeholder={tx('Suche nach Kennung, Beschreibung, Ort')}
                  className="pl-9"
                />
              </div>
            </div>
            {visible.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                {tx('Keine Bilder gefunden.')}
              </div>
            ) : (
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
                {visible.slice(0, shown).map(b => (
                  <button
                    key={b.record_id}
                    type="button"
                    onClick={() => crud.bilder.openDetail(b)}
                    className="group text-left rounded-xl border border-border overflow-hidden bg-background hover:shadow-md transition-shadow min-w-0"
                  >
                    <div className="aspect-square bg-muted overflow-hidden">
                      {b.fields.bild_datei ? (
                        <img src={b.fields.bild_datei} alt={b.fields.bild_kennung ?? ''} loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-muted-foreground"><IconPhoto size={32} /></div>
                      )}
                    </div>
                    <div className="p-2 min-w-0">
                      <div className="text-sm font-medium truncate">{b.fields.bild_kennung ?? '—'}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {[b.fields.ort, b.fields.aufnahmedatum ? formatDate(b.fields.aufnahmedatum) : ''].filter(Boolean).join(' · ') || tx('Keine Angaben')}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {visible.length > shown && (
              <div className="p-4 pt-0 text-center">
                <button type="button" onClick={() => setShown(s => s + PAGE)} className={`${linkCls} border border-border hover:bg-muted`}>
                  {tx('Mehr anzeigen')}
                </button>
              </div>
            )}
          </section>
        }
        aside={
          <>
            <WorkList
              title={tx('Letzte Downloads')}
              max={6}
              items={sortedDownloads.map(d => ({
                id: d.record_id,
                title: `${d.fields.person_vorname ?? ''} ${d.fields.person_nachname ?? ''}`.trim() || '—',
                secondLine: (
                  <>
                    <span className="font-medium">{d.bildName || '—'}</span>
                    <span className="text-muted-foreground"> · {formatDateTime(d.fields.download_zeitpunkt)}</span>
                  </>
                ),
                icon: <IconDownload size={16} className="text-muted-foreground" />,
              }))}
              onItemClick={id => {
                const r = downloads.find(x => x.record_id === id);
                if (r) crud.downloads.openDetail(r);
              }}
              empty={{
                text: tx('Noch keine Downloads — lade ein Bild herunter.'),
                action: { label: tx('Bild herunterladen'), onClick: () => { window.location.hash = '#/intents/bild-herunterladen'; } },
              }}
            />
            <section className="rounded-2xl border border-border bg-card overflow-hidden">
              <h2 className="font-semibold p-4 border-b border-border">{tx('Bilder nach Ort')}</h2>
              <ul className="divide-y divide-border max-h-96 overflow-y-auto">
                {nachOrt.map(([ort, items]) => (
                  <li key={ort || '__none'} className="p-3 min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium min-w-0">
                      <IconMapPin size={16} className="shrink-0 text-muted-foreground" />
                      <span className="truncate">{ort || tx('Ohne Ort')}</span>
                      <span className="text-xs text-muted-foreground font-normal">({items.length})</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {items.map(b => (
                        <span key={b.record_id} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-background text-xs overflow-hidden pr-2.5">
                          <a
                            href={b.fields.bild_datei || undefined}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={tx('Bild öffnen')}
                            title={tx('Bild öffnen')}
                            className="h-10 w-10 shrink-0 bg-muted flex items-center justify-center text-muted-foreground overflow-hidden"
                          >
                            {b.fields.bild_datei ? (
                              <img src={b.fields.bild_datei} alt={b.fields.bild_kennung ?? ''} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                              <IconPhoto size={18} />
                            )}
                          </a>
                          <button
                            type="button"
                            onClick={() => crud.bilder.openDetail(b)}
                            className="min-w-0 truncate py-2 hover:underline"
                          >
                            {b.fields.bild_kennung ?? '—'}
                          </button>
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <WorkList
              title={tx('Bilder ohne Beschreibung')}
              max={6}
              items={ohneBeschreibung.map(b => ({
                id: b.record_id,
                title: b.fields.bild_kennung ?? '—',
                secondLine: <span className="text-muted-foreground">{formatDate(b.fields.aufnahmedatum) !== '—' ? formatDate(b.fields.aufnahmedatum) : tx('Ohne Datum')}</span>,
                action: crud.bilder.canWrite ? { label: tx('Ergänzen'), onClick: () => crud.bilder.openEdit(b) } : undefined,
              }))}
              onItemClick={openBild}
              empty={{
                text: tx('Alle Bilder sind beschrieben.'),
                action: crud.bilder.canWrite ? { label: tx('Bild anlegen'), onClick: () => crud.bilder.openCreate({}) } : undefined,
              }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
