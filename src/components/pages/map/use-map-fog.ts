import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useMemo, useState } from 'react';

import {
  MAX_FOG_TILES,
  mapFogGroupSchema,
  type MapFogGroup,
} from '@/db/schemas/map-fog-group/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { EditorTool } from '@/utils/editor-types';
import { useAppForm } from '@/utils/form';
import type { DragPoint } from '@/utils/map-dnd';
import { getHiddenFogTiles } from '@/utils/map-fog';

export type FogDraft = {
  id?: string;
  expectedVersion?: number;
  tiles: Set<string>;
};
const EMPTY_GROUPS: MapFogGroup[] = [];

export function useMapFog(
  map: MapWithChunks | undefined,
  setTool: (tool: EditorTool) => void
) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<FogDraft | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const sourceGroups = map?.fogGroups ?? EMPTY_GROUPS;
  const groups = useMemo(
    () =>
      sourceGroups.toSorted(
        (first, second) => Number(first.revealed) - Number(second.revealed)
      ),
    [sourceGroups]
  );
  const groupsByPosition = useMemo(() => {
    const positions = new Map<string, string>();
    for (const group of groups) {
      for (const key of group.tiles) {
        if (!positions.has(key)) positions.set(key, group.id);
      }
    }
    return positions;
  }, [groups]);
  const groupAt = useCallback(
    (point: DragPoint) => groupsByPosition.get(`${point.x}:${point.y}`),
    [groupsByPosition]
  );
  const hoverMap = useCallback(
    (point: DragPoint | null) => {
      setHoveredGroupId(point ? (groupAt(point) ?? null) : null);
    },
    [groupAt]
  );
  const highlightedGroupId =
    hoveredGroupId ?? (open ? (draft?.id ?? selectedGroupId) : null);
  const highlightedTiles = useMemo(() => {
    if (open && draft && (!hoveredGroupId || highlightedGroupId === draft.id))
      return draft.tiles;
    const group = groups.find((group) => group.id === highlightedGroupId);
    return group ? new Set(group.tiles) : undefined;
  }, [open, draft, hoveredGroupId, highlightedGroupId, groups]);
  const canManage = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const hidden = useMemo(() => getHiddenFogTiles(groups), [groups]);
  const renderHidden = useMemo(
    () =>
      getHiddenFogTiles(
        canManage && open && draft?.id
          ? groups.map((group) =>
              group.id === draft.id ? { ...group, tiles: draft.tiles } : group
            )
          : groups
      ),
    [canManage, open, draft, groups]
  );
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.map.getMapById.pathKey() });
  const save = useMutation(
    trpc.map.saveFogGroup.mutationOptions({ onSuccess: refresh })
  );
  const reveal = useMutation(
    trpc.map.revealFogGroup.mutationOptions({ onSuccess: refresh })
  );
  const remove = useMutation(
    trpc.map.deleteFogGroup.mutationOptions({ onSuccess: refresh })
  );
  const pending = save.isPending || reveal.isPending || remove.isPending;
  const cancel = () => {
    setDraft(null);
    setTool('select');
    setError('');
  };
  const toggle = () => {
    if (pending) return;
    // Closing suspends painting but preserves the unsaved draft.
    setOpen((current) => !current);
    setHoveredGroupId(null);
    setTool('select');
  };
  const inspect = (groupId: string) => {
    if (!canManage || pending) return;
    setOpen(true);
    if (draft && draft.id !== groupId) {
      setStatus(t`Save or cancel your edit before selecting another group.`);
      return;
    }
    setSelectedGroupId(groupId);
    setHoveredGroupId(null);
  };
  const edit = (group?: MapFogGroup) => {
    if (pending) return;
    setOpen(true);
    setSelectedGroupId(group?.id ?? null);
    setHoveredGroupId(null);
    setDraft(
      group
        ? {
            id: group.id,
            expectedVersion: group.version,
            tiles: new Set(group.tiles),
          }
        : { tiles: new Set<string>() }
    );
    form.reset(
      { name: group?.name ?? t`Fog group` },
      { keepDefaultValues: true }
    );
    setError('');
    setStatus('');
    setTool('fog-add');
  };
  const paint = useCallback(
    (points: DragPoint[], erase: boolean) => {
      if (!canManage || pending) return;
      setDraft((current) => {
        if (!current) return current;
        const tiles = new Set(current.tiles);
        for (const { x, y } of points) {
          const key = `${x}:${y}`;
          if (erase) {
            tiles.delete(key);
          } else if (tiles.size < MAX_FOG_TILES) tiles.add(key);
        }
        return { ...current, tiles };
      });
    },
    [canManage, pending]
  );
  const run = async (action: () => Promise<unknown>, success: string) => {
    setError('');
    setStatus('');
    try {
      await action();
      setStatus(success);
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t`Could not update fog`
      );
      await refresh();
      return false;
    }
  };
  const form = useAppForm({
    defaultValues: { name: '' },
    validators: { onSubmit: mapFogGroupSchema.pick({ name: true }) },
    onSubmit: async ({ value: { name } }) => {
      if (!map || !draft || pending || !draft.tiles.size) return;
      if (
        await run(
          () =>
            save.mutateAsync({
              ...draft,
              name,
              mapId: map.id,
              tiles: [...draft.tiles],
            }),
          t`Fog group saved`
        )
      )
        cancel();
    },
  });
  return {
    open,
    draft,
    setDraft,
    error,
    status,
    pending,
    groups,
    hoveredGroupId,
    selectedGroupId,
    highlightedTiles,
    groupAt,
    hoverMap,
    hoverGroup: setHoveredGroupId,
    inspect,
    hidden,
    renderHidden,
    canManage,
    toggle,
    cancel,
    edit,
    paint,
    form,
    reveal: async (group: MapFogGroup) => {
      if (pending) return;
      await run(
        () =>
          reveal.mutateAsync({
            mapId: group.mapId,
            id: group.id,
            expectedVersion: group.version,
            revealed: !group.revealed,
          }),
        group.revealed ? t`Group hidden` : t`Group revealed`
      );
    },
    remove: async (group: MapFogGroup) => {
      if (pending) return;
      await run(
        () =>
          remove.mutateAsync({
            mapId: group.mapId,
            id: group.id,
            expectedVersion: group.version,
          }),
        t`Fog group deleted`
      );
    },
  };
}
