/**
 * Bilder erfassen — 2-Schritt-Wizard für mehrere Bilder in einem Zug.
 * Steps: 1) Bilder aufnehmen / wählen, Identifikator vergeben, optional Beschreibung, Ort, Datum → 2) Prüfen & speichern.
 * Reads: bilder (Eindeutigkeitsprüfung des Identifikators). Writes: bilder (ein Datensatz je Eintrag, über flow.submit).
 * Composes: IntentWizardShell, ListEntries, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useRef, useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { ListEntries } from '@/components/blocks/ListEntries';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import type { ListEntry } from '@/lib/journey/flows/BilderErfassen';
import { useBilderErfassenFlow } from '@/lib/journey/flows/BilderErfassen';
import { tx } from '@/i18n';

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

export default function BilderErfassenPage() {
  const [step, setStep] = useState(1);
  const entriesRef = useRef<ListEntry[]>([]);

  const flow = useBilderErfassenFlow({
    steps: { bild_datei: 1, bild_kennung: 1, beschreibung: 1, ort: 1, aufnahmedatum: 1 },
    check: async ctx => {
      const message = tx('Dieser Identifikator ist schon vergeben. Bitte einen anderen wählen.');
      const kennungen = entriesRef.current.map(e => norm(e.values.bild_kennung));
      if (new Set(kennungen).size !== kennungen.length) return message;
      for (const k of kennungen) {
        if (!k) continue;
        const safe = k.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const hits = await ctx.port.list('bilder', { filter: `r.v_bild_kennung == '${safe}'`, limit: 1 });
        if (hits.length > 0) return message;
        // vSQL is case-sensitive: compare the stored value too, in case the casing differs
        const all = await ctx.port.list('bilder', { fields: ['bild_kennung'], limit: 500 });
        if (all.some(r => norm(r.fields.bild_kennung) === k)) return message;
      }
      return null;
    },
  });
  entriesRef.current = flow.lists.bilder.entries as unknown as ListEntry[];

  return (
    <IntentWizardShell
      title={tx('Bilder erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Mehrere Bilder aufnehmen und mit eindeutigem Identifikator speichern.'),
        needs: [tx('Handy-Fotos oder Bilder aus der Fotomediathek'), tx('Ein eindeutiger Identifikator je Bild')],
      }}
    >
      <WizardStep
        label={tx('Bilder')}
        heading={tx('Bilder erfassen')}
        description={tx('Bild aufnehmen oder wählen, Identifikator vergeben und mit „Hinzufügen“ ablegen. Beschreibung, Ort und Datum sind optional.')}
      >
        <ListEntries list={flow.lists.bilder}>
          <Bound form={flow.forms.bilder} name="bild_datei" />
          <Bound form={flow.forms.bilder} name="bild_kennung" hint={tx('Muss für jedes Bild einzigartig sein')} />
          <Bound form={flow.forms.bilder} name="beschreibung" />
          <Bound form={flow.forms.bilder} name="ort" />
          <Bound form={flow.forms.bilder} name="aufnahmedatum" />
        </ListEntries>
        <StepNav hideBack onNext={() => flow.validateStep(1)} nextStepLabel={tx('Prüfen')} />
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            whatHappensNext={tx('Jedes Bild wird als eigener Eintrag gespeichert.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Bild herunterladen'), href: '#/intents/bild-herunterladen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
