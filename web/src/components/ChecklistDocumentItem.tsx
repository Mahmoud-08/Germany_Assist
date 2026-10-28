import type { ChecklistDocument } from '../api/client';
import { STATUS_LABEL } from '../labels';
import { ContentSourceNote } from './ContentSourceNote';

interface Props {
  item: ChecklistDocument;
  stepTitles: Map<string, string>; // step key -> title
}

export function ChecklistDocumentItem({ item, stepTitles }: Props) {
  const { document } = item;
  const steps = item.stepKeys.map((k) => stepTitles.get(k) ?? k);

  return (
    <li>
      <strong>{document.name}</strong>
      <dl className="facts">
        {/* Same words as everywhere else: Required / Not required / Not known yet. */}
        <dt>Translation</dt>
        <dd>{STATUS_LABEL[document.needs_translation]}</dd>
        <dt>Attestation</dt>
        <dd>{STATUS_LABEL[document.needs_attestation]}</dd>
        {steps.length > 0 && (
          <>
            <dt>Steps</dt>
            <dd>{steps.join(', ')}</dd>
          </>
        )}
      </dl>
      {document.notes && <p>{document.notes}</p>}
      <ContentSourceNote source={document.source} />
    </li>
  );
}
