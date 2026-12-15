// Writes the validated content files into the database.
// A sync, not a wipe: items are matched by `key`, so editing a file updates the same row,
// and rows whose key is gone from the files are deleted. Programs and user data are never touched.
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { Content, DocumentItem, StepItem } from './content.schema';

export interface SyncResult {
  steps: number;
  documents: number;
  removedSteps: number;
  removedDocuments: number;
}

// The Arabic parts of an item, for details.ar. `where_ar` is left out here: it has its own column.
// Returns undefined when there is nothing, so the key is not stored at all.
function arDetails(ar: object | undefined): Prisma.InputJsonObject | undefined {
  if (!ar) return undefined;
  const rest: Record<string, unknown> = { ...ar };
  delete rest.where_ar;
  return Object.keys(rest).length > 0
    ? (rest as Prisma.InputJsonObject)
    : undefined;
}

// Display-only details go in one JSON column. Empty parts are left out, not stored as [].
function stepDetails(s: StepItem): Prisma.InputJsonObject {
  const details: Prisma.InputJsonObject = { phase: s.phase };
  const optional: Record<string, unknown> = {
    where: s.where,
    appliesTo: s.applies_to,
    when: s.when,
    chooseOne: s.choose_one,
    dependsOnAny: s.depends_on_any.length > 0 ? s.depends_on_any : undefined,
    tips: s.tips.length > 0 ? s.tips : undefined,
    warnings: s.warnings.length > 0 ? s.warnings : undefined,
    places: s.places.length > 0 ? s.places : undefined,
    links: s.links.length > 0 ? s.links : undefined,
    linksKind: s.links_kind,
    costSource: s.cost?.source,
    estimatedDaysSource: s.estimated_days_source,
    ar: arDetails(s.ar),
  };
  for (const [name, value] of Object.entries(optional)) {
    if (value !== undefined) {
      (details as Record<string, unknown>)[name] = value;
    }
  }
  return details;
}

// The source row belongs to one item. When the item changes, its source is updated in place.
function sourceData(item: StepItem | DocumentItem) {
  return {
    url: item.source.url,
    quote: item.source.quote,
    fetchedAt: new Date(item.source.checked_at),
    contentHash: 'manual-entry',
  };
}

async function syncSteps(tx: Prisma.TransactionClient, steps: StepItem[]) {
  const existing = await tx.step.findMany({
    select: { id: true, key: true, sourceId: true },
  });
  const existingByKey = new Map(existing.map((s) => [s.key, s]));

  for (const s of steps) {
    const fields = {
      title: s.title,
      details: stepDetails(s),
      estimatedDays: s.estimated_days ?? null,
      costMin: s.cost?.min ?? null,
      costMax: s.cost?.max ?? null,
      costCurrency: s.cost?.currency ?? null,
      whereAr: s.ar?.where_ar ?? null,
      phaseOrder: s.phase_order,
      lastVerifiedAt: s.verified_at ? new Date(s.verified_at) : null,
    };
    const source = sourceData(s);
    if (existingByKey.has(s.key)) {
      await tx.step.update({
        where: { key: s.key },
        data: { ...fields, source: { update: source } },
      });
    } else {
      await tx.step.create({
        data: { key: s.key, ...fields, source: { create: source } },
      });
    }
  }

  // Dependencies are rewritten for every step: simplest way to also drop removed ones.
  const ids = new Map(
    (await tx.step.findMany({ select: { id: true, key: true } })).map((s) => [
      s.key,
      s.id,
    ]),
  );
  await tx.stepDependency.deleteMany();
  await tx.stepDependency.createMany({
    data: steps.flatMap((s) =>
      s.depends_on.map((dep) => ({
        stepId: ids.get(s.key)!,
        dependsOnStepId: ids.get(dep)!,
      })),
    ),
  });

  const keep = steps.map((s) => s.key);
  const gone = existing.filter((e) => !keep.includes(e.key));
  await tx.step.deleteMany({ where: { id: { in: gone.map((g) => g.id) } } });
  await tx.source.deleteMany({
    where: { id: { in: gone.map((g) => g.sourceId) } },
  });
  return { ids, removed: gone.length };
}

async function syncDocuments(
  tx: Prisma.TransactionClient,
  documents: DocumentItem[],
  stepIds: Map<string, string>,
) {
  const existing = await tx.document.findMany({
    select: { id: true, key: true, sourceId: true },
  });
  const existingKeys = new Set(existing.map((d) => d.key));

  for (const d of documents) {
    const ar = arDetails(d.ar);
    const details: Record<string, unknown> = {};
    if (ar) details.ar = ar;
    if (d.where_to_get) details.whereToGet = d.where_to_get;
    const fields = {
      name: d.name,
      needsTranslation: d.needs_translation,
      needsAttestation: d.needs_attestation,
      notes: d.notes ?? null,
      // Prisma needs the explicit "no value" for a JSON column, not null.
      details:
        Object.keys(details).length > 0
          ? (details as Prisma.InputJsonObject)
          : Prisma.DbNull,
    };
    const source = sourceData(d);
    if (existingKeys.has(d.key)) {
      await tx.document.update({
        where: { key: d.key },
        data: { ...fields, source: { update: source } },
      });
    } else {
      await tx.document.create({
        data: { key: d.key, ...fields, source: { create: source } },
      });
    }
  }

  const ids = new Map(
    (await tx.document.findMany({ select: { id: true, key: true } })).map(
      (d) => [d.key, d.id],
    ),
  );
  await tx.documentStep.deleteMany();
  await tx.documentStep.createMany({
    data: documents.flatMap((d) =>
      d.steps.map((stepKey) => ({
        documentId: ids.get(d.key)!,
        stepId: stepIds.get(stepKey)!,
      })),
    ),
  });

  const keep = documents.map((d) => d.key);
  const gone = existing.filter((e) => !keep.includes(e.key));
  await tx.document.deleteMany({
    where: { id: { in: gone.map((g) => g.id) } },
  });
  await tx.source.deleteMany({
    where: { id: { in: gone.map((g) => g.sourceId) } },
  });
  return gone.length;
}

// All or nothing: if anything fails, the database stays as it was.
export async function syncContent(
  prisma: PrismaClient,
  content: Content,
): Promise<SyncResult> {
  return prisma.$transaction(async (tx) => {
    const { ids, removed } = await syncSteps(tx, content.steps);
    const removedDocuments = await syncDocuments(tx, content.documents, ids);
    return {
      steps: content.steps.length,
      documents: content.documents.length,
      removedSteps: removed,
      removedDocuments,
    };
  });
}
