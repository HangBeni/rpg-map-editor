import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';

import { AssetManipulator } from '@/components/pages/asset/asset-manipulator';
import {
  getTokenTemplateFormValues,
  type TokenTemplateForm,
} from '@/db/schemas/token-template/validation';

const assetSearchSchema = z.object({
  map: z.string().min(1).optional(),
  template: z.string().min(1).optional(),
  token: z.string().min(1).optional(),
});

export const Route = createFileRoute('/_protected/asset/$id')({
  validateSearch: (search) => assetSearchSchema.parse(search),
  loaderDeps: ({ search }) => ({
    map: search.map,
    template: search.template,
    token: search.token,
  }),
  loader: async ({
    context: { auth, queryClient, trpc },
    params: { id },
    deps,
  }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }
    const { url } = await queryClient.query(
      trpc.asset.getUrl.queryOptions({ id })
    );
    // Optional targets: when present, the manipulated image is applied to
    // the token's icon override or the template's icon on save.
    const token =
      deps.token && deps.map
        ? await queryClient.query(
            trpc.token.getForMap.queryOptions({
              id: deps.token,
              mapId: deps.map,
            })
          )
        : null;
    let template: TokenTemplateForm | null = null;
    if (deps.template) {
      try {
        template = getTokenTemplateFormValues(
          await queryClient.query(
            trpc.tokenTemplate.getById.queryOptions({ id: deps.template })
          )
        );
      } catch {
        // Template vanished; fall back to a plain asset manipulation.
      }
    }
    return { id, imageUrl: url, template, token };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { id, imageUrl, template, token } = Route.useLoaderData();
  const target = template
    ? { assetId: id, template, type: 'template' as const }
    : token
      ? {
          assetId: id,
          token: {
            id: token.id,
            mapId: token.mapId,
            metadata: token.metadata,
            version: token.version,
          },
          type: 'token' as const,
        }
      : { assetId: id, type: 'asset' as const };
  return <AssetManipulator imageUrl={imageUrl} target={target} />;
}
