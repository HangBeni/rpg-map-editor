import z from 'zod';

import {
  tokenCatalogCategories,
  type TokenCatalogCategory,
  tokenCatalogIdPattern,
} from '@/utils/token-import/srd';

const catalogUrl = 'https://www.dnd5eapi.co/api/2014';
const catalogImageUrl = 'https://www.dnd5eapi.co/api/images';
const catalogId = z.string().max(100).regex(tokenCatalogIdPattern);
const catalogIdentity = z.object({
  index: catalogId,
  name: z.string().trim().min(1),
});
const catalogIndex = z.object({ results: z.array(catalogIdentity) });

const catalogRecords = {
  monsters: z.looseObject({
    ...catalogIdentity.shape,
    armor_class: z.array(z.unknown()),
    hit_points: z.number(),
  }),
  equipment: z.looseObject({
    ...catalogIdentity.shape,
    equipment_category: z.object({ name: z.string() }),
  }),
  'magic-items': z.looseObject({
    ...catalogIdentity.shape,
    desc: z.array(z.string()),
  }),
};

type CatalogEntry = {
  category: TokenCatalogCategory;
  id: string;
  name: string;
};

export class TokenCatalogEntryNotFoundError extends Error {
  constructor() {
    super('The SRD catalog entry was not found.');
  }
}

async function fetchCatalog(
  category: TokenCatalogCategory,
  id?: string
): Promise<unknown> {
  const path = id === undefined ? category : `${category}/${id}`;
  const response = await fetch(`${catalogUrl}/${path}`, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 404 && id !== undefined) {
    throw new TokenCatalogEntryNotFoundError();
  }
  if (!response.ok) throw new Error('The SRD catalog request failed.');
  return response.json();
}

export async function fetchTokenCatalogIndex(
  kind: 'monster' | 'item'
): Promise<CatalogEntry[]> {
  const categories =
    kind === 'monster'
      ? [tokenCatalogCategories[0]]
      : tokenCatalogCategories.slice(1);
  const indexes = await Promise.all(
    categories.map(async (category) => {
      const { results } = catalogIndex.parse(await fetchCatalog(category));
      return results.map(({ index, name }) => ({ category, id: index, name }));
    })
  );
  return indexes.flat();
}

export async function fetchTokenCatalogEntry(
  category: TokenCatalogCategory,
  id: string
): Promise<{ json: string; portraitUrl: string | null }> {
  const checkedCategory = z.enum(tokenCatalogCategories).parse(category);
  const checkedId = catalogId.parse(id);
  const record = catalogRecords[checkedCategory].parse(
    await fetchCatalog(checkedCategory, checkedId)
  );
  if (record.index !== checkedId) {
    throw new Error('The SRD catalog returned a different entry.');
  }
  const image = record.image;
  const imagePath = `${checkedCategory}/${checkedId}`;
  const extension = ['png', 'jpg', 'jpeg', 'webp'].find(
    (ext) =>
      image === `/api/images/${imagePath}.${ext}` ||
      image === `/api/2014/images/${imagePath}.${ext}`
  );
  delete record.image;
  return {
    json: JSON.stringify({ srd: { category: checkedCategory, record } }),
    portraitUrl: extension
      ? `${catalogImageUrl}/${imagePath}.${extension}`
      : null,
  };
}
