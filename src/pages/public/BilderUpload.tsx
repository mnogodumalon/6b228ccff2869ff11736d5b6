import { useEffect, useMemo, useState } from 'react';
import { PublicShell } from '@/components/PublicShell';
import { Button } from '@/components/ui/button';
import { Bound } from '@/components/blocks/Bound';
import { FieldErrorSummary } from '@/components/blocks/FieldErrorSummary';
import { QrCode, encodeQr } from '@/components/widgets/QrCode';
import { tx } from '@/i18n';
import { useStepForm, useJourneySubmit } from '@/lib/journey';
import { createPublicPort } from '@/lib/journey/publicPort';
import {
  loadPublicPagesConfig, prepareChallenge, PageUnavailableError,
  type PublicPagesConfig, type PublicPageConfig,
} from '@/lib/publicClient';

const SLUG = 'bilder-upload';

function downloadQrPng(value: string) {
  const m = encodeQr(value);
  const margin = 4;
  const px = 12;
  const dim = m.length + margin * 2;
  const canvas = document.createElement('canvas');
  canvas.width = dim * px;
  canvas.height = dim * px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  m.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) ctx.fillRect((x + margin) * px, (y + margin) * px, px, px);
  }));
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bilder-upload-qr.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, 'image/png');
}

function QrSection() {
  const url = typeof window !== 'undefined' ? window.location.href : '';
  let canDownload = true;
  try { encodeQr(url); } catch { canDownload = false; }
  return (
    <section className="mt-8 border-t pt-6 text-center">
      <h2 className="text-lg font-semibold">{tx('Diese Seite teilen')}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{tx('Scanne den QR-Code, um die Upload-Seite auf einem anderen Gerät zu öffnen.')}</p>
      <div className="mx-auto mt-4 w-48 max-w-full overflow-hidden rounded-xl border bg-white p-1">
        <QrCode value={url} title={tx('QR-Code zu dieser Seite')} />
      </div>
      {canDownload && (
        <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={() => downloadQrPng(url)}>
          
          {tx('QR-Code als PNG herunterladen')}
        </Button>
      )}
    </section>
  );
}

function UploadForm({ cfg, page }: { cfg: PublicPagesConfig; page: PublicPageConfig }) {
  const port = useMemo(() => createPublicPort(cfg, page), [cfg, page]);
  const f = useStepForm('bilder', { fields: ['bild_datei', 'beschreibung', 'ort', 'aufnahmedatum'], autoComplete: true });
  const submit = useJourneySubmit(
    port,
    [{ key: 'bild', entity: 'bilder', form: f, primary: true }],
    { draftKey: SLUG },
  );
  const file = f.get('bild_datei');
  const preview = typeof file === 'string' && file.startsWith('data:image') ? file : null;

  const again = () => {
    submit.reset();
    f.reset();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void submit.run();
  };

  if (submit.result) {
    return (
      <PublicShell title={tx('Bild hochladen')}>
        <div data-journey-success="" className="rounded-xl bg-muted/40 p-6 text-center">
          <div aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-2xl text-green-700">✓</div>
          <h2 className="mt-3 text-xl font-semibold">{tx('Danke, dein Bild ist angekommen!')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{tx('Dein Bild wurde erfolgreich hochgeladen.')}</p>
          <Button type="button" data-journey-again="" className="mt-5 min-h-11" onClick={again}>
            {tx('Weiteres Bild hochladen')}
          </Button>
        </div>
        <QrSection />
      </PublicShell>
    );
  }

  return (
    <PublicShell title={tx('Bild hochladen')} description={tx('Wähle ein Bild aus oder mache direkt ein Foto – fertig in wenigen Sekunden.')}>
      <form onSubmit={onSubmit} onFocus={() => prepareChallenge(cfg, page, 'POST', `/apps/${page.endpoints?.find(ep => ep.op === 'create')?.app_id}/records`)} className="space-y-5" noValidate>
        <div className="space-y-3">
          <Bound form={f} name="bild_datei" label={tx('Bild')} hint={tx('Tippe auf das Feld, um ein Bild auszuwählen (max. 10 MB).')} />
          {preview && (
            <div className="flex items-center gap-3 rounded-xl border p-2">
              <img src={preview} alt={tx('Vorschau deines Bildes')} className="h-24 w-24 rounded-lg object-cover" />
              <span className="text-sm text-muted-foreground">{tx('Vorschau')}</span>
            </div>
          )}
        </div>
        <Bound form={f} name="beschreibung" label={tx('Beschreibung')} hint={tx('Optional')} />
        <Bound form={f} name="ort" label={tx('Ort')} hint={tx('Optional')} />
        <Bound form={f} name="aufnahmedatum" label={tx('Datum')} hint={tx('Optional')} />
        <FieldErrorSummary forms={[f]} />
        {submit.error && !submit.offline && (
          <p role="alert" className="text-sm text-destructive">{tx('Das Hochladen hat leider nicht geklappt. Bitte versuche es noch einmal.')}</p>
        )}
        {submit.offline && (
          <p role="status" className="text-sm text-muted-foreground">{tx('Keine Verbindung — deine Eingaben sind gesichert.')}</p>
        )}
        <Button type="submit" size="lg" className="min-h-12 w-full" disabled={submit.submitting}>
          {submit.submitting ? tx('Wird hochgeladen …') : tx('Bild hochladen')}
        </Button>
      </form>
      <QrSection />
    </PublicShell>
  );
}

export default function BilderUpload() {
  const [cfg, setCfg] = useState<PublicPagesConfig | null>(null);
  const [page, setPage] = useState<PublicPageConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPublicPagesConfig(SLUG)
      .then(c => {
        setCfg(c);
        setPage(c?.pages[SLUG] ?? null);
      })
      .catch(e => {
        if (!(e instanceof PageUnavailableError)) console.error(e);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !cfg || !page) {
    return <PublicShell loading={loading} unavailable={!loading} />;
  }
  return <UploadForm cfg={cfg} page={page} />;
}
