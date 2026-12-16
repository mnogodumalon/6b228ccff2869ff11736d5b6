/**
 * Bild herunterladen — 3-Schritt-Wizard.
 * Steps: 1) Bild wählen → 2) Name der Person → 3) Prüfen & Download festhalten.
 * Reads: bilder. Writes: downloads (Zeitpunkt wird vom Ablauf gesetzt).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate } from '@/lib/journey';
import { useBildHerunterladenFlow } from '@/lib/journey/flows/BildHerunterladen';
import { tx } from '@/i18n';

export default function BildHerunterladenPage() {
  const [step, setStep] = useState(1);
  const bildRef = useRef<unknown>(null);

  const flow = useBildHerunterladenFlow({
    steps: { bild: 1, person_vorname: 2, person_nachname: 2 },
    items: {
      bild: r => {
        const datei = fieldText(r, 'bild_datei');
        const datum = fieldDate(r, 'aufnahmedatum');
        const ort = fieldText(r, 'ort');
        const teile = [ort, datum ? format(parseISO(datum), 'dd.MM.yyyy') : ''].filter(Boolean);
        return {
          id: r.id,
          title: fieldText(r, 'bild_kennung'),
          subtitle: teile.join(' · ') || undefined,
          icon: datei.startsWith('http') ? (
            <img src={datei} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" loading="lazy" />
          ) : undefined,
        };
      },
    },
    check: () => (bildRef.current ? null : tx('Bitte zuerst ein Bild auswählen.')),
  });
  bildRef.current = flow.forms.downloads.get('bild');

  return (
    <IntentWizardShell
      title={tx('Bild herunterladen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Wähle ein Bild und halte fest, wer es wann heruntergeladen hat.'),
        needs: [tx('Das gewünschte Bild'), tx('Vor- und Nachname der Person')],
      }}
    >
      <WizardStep label={tx('Bild')} description={tx('Welches Bild soll heruntergeladen werden?')}>
        <EntitySelectStep
          {...flow.picks.bild.select}
          {...flow.pick('bild')}
          avatar="none"
          searchPlaceholder={tx('Kennung, Beschreibung oder Ort …')}
        />
      </WizardStep>

      <WizardStep label={tx('Person')} description={tx('Wer lädt das Bild herunter?')} needs={['bild']}>
        <div className="space-y-4">
          <Bound form={flow.forms.downloads} name="person_vorname" />
          <Bound form={flow.forms.downloads} name="person_nachname" />
          <StepNav
            onBack={() => setStep(1)}
            onNext={() => flow.validateStep(2)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[
              {
                key: 'download_zeitpunkt',
                label: tx('Zeitpunkt'),
                value: tx('Wird beim Festhalten automatisch gesetzt'),
              },
            ]}
            whatHappensNext={tx('Der Download wird mit Person, Bild und aktuellem Zeitpunkt festgehalten.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          title={tx('Download festgehalten')}
          next={[
            { label: tx('Weiteres Bild herunterladen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Bilder erfassen'), href: '#/intents/bilder-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
