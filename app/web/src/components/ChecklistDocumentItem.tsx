import type { ChecklistDocument, ContentDocument } from '../api/client';
import { STATUS_LABEL } from '../labels';
import { ContentSourceNote } from './ContentSourceNote';
import { LinkedText } from './LinkedText';

interface Props {
  item: ChecklistDocument;
  stepTitles: Map<string, string>; // step key -> title
}

// GM-65: which office or person gives you this paper. It has its own source, because the
// document's source is about stamps and translation.
function WhereToGet({ where }: { where: ContentDocument['where_to_get'] }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="eyebrow">Where to get it</p>
      {where ? (
        <>
          <p>
            <LinkedText text={where.office} />
          </p>
          {where.how && (
            <p className="card-meta">
              <LinkedText text={where.how} />
            </p>
          )}
          {where.source && <ContentSourceNote source={where.source} />}
        </>
      ) : (
        <p>Not known yet.</p>
      )}
    </div>
  );
}

export function ChecklistDocumentItem({ item, stepTitles }: Props) {
  const { document } = item;
  const steps = item.stepKeys.map((k) => stepTitles.get(k) ?? k);

  return (
    <li className="flex h-full flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container p-6">
      <h3 className="text-headline-sm">{document.name}</h3>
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
      {document.notes && (
        <p>
          <LinkedText text={document.notes} />
        </p>
      )}
      <WhereToGet where={document.where_to_get} />
      <ContentSourceNote source={document.source} />
    </li>
  );
}
