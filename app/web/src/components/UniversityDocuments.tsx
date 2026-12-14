import type { DocumentItem, UniversityDocuments as Docs } from '../api/client';
import { formatDate } from '../labels';
import {
  DOCUMENT_STATUS_LABEL,
  documentLabel,
  groupDocuments,
  pdfPageNote,
} from '../lib/universityDocuments';

// GM-68: what the university's own pages say an applicant must hand in. The owner's fixed list of
// 17 items, plus any other item a page names. Read by a model from stored pages and checked by code
// (every quote is on the page), but not checked by a person yet: hence the notice.

function Item({ item }: { item: DocumentItem }) {
  // The first source's description says what exactly is asked; all sources keep their quote.
  const description = item.sources.find((s) => s.description)?.description;
  return (
    <li>
      <p>
        <strong>{documentLabel(item)}</strong>
        {' · '}
        <span className={`doc-status doc-status-${item.status}`}>
          {DOCUMENT_STATUS_LABEL[item.status]}
        </span>
      </p>
      {description && <p>{description}</p>}
      {item.sources.map((s, i) => (
        <details className="source" key={i}>
          <summary>
            Source{item.sources.length > 1 ? ` ${i + 1}` : ''}
          </summary>
          <blockquote>{s.quote}</blockquote>
          <p>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.url}
            </a>
            {pdfPageNote(s.pdfPage)}
            {' · checked '}
            {formatDate(s.fetchedAt)}
          </p>
        </details>
      ))}
    </li>
  );
}

export function UniversityDocuments({ docs }: { docs: Docs }) {
  const { shown, notStated } = groupDocuments(docs.items, docs.extras);
  return (
    <section className="section" aria-labelledby="university-documents">
      <h2 id="university-documents">
        Additional documents (data gotten from the university website)
      </h2>
      {/* The owner's wording, always shown. */}
      <p className="note" role="note">
        Requirements may change. Always confirm with the university's official
        website before applying.
      </p>
      {docs.readAt === null ? (
        <p>Not read from the university website yet.</p>
      ) : (
        <>
          <p className="text-label-md text-on-surface-variant">
            Read from the university's pages on {formatDate(docs.readAt)}.
            Not checked by a person yet.
          </p>
          {shown.length === 0 ? (
            <p>The pages we read name none of these documents.</p>
          ) : (
            <ul className="rows">
              {shown.map((item) => (
                <Item key={`${item.kind}-${item.name ?? ''}`} item={item} />
              ))}
            </ul>
          )}
          {notStated.length > 0 && (
            <details className="source">
              <summary>
                Not stated on the pages we read ({notStated.length})
              </summary>
              <p>
                {notStated.map(documentLabel).join(' · ')}
              </p>
              <p>
                "Not stated" does not mean "not required": ask the university.
              </p>
            </details>
          )}
        </>
      )}
    </section>
  );
}
