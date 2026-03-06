import { useLingui } from '@lingui/react/macro';
import { createFileRoute } from '@tanstack/react-router';

import { TodoList } from '@/components/todo-list';

export const Route = createFileRoute('/_protected/dashboard')({
  component: RouteComponent,
  beforeLoad: async ({ context: { queryClient, trpc, auth, collections } }) => {
    if (auth?.user.permissions.showTodo) {
      await queryClient.ensureQueryData(trpc.todo.get.queryOptions());
    }
    await collections.todo.preload();
  },
});

function RouteComponent() {
  const { auth, collections } = Route.useRouteContext();
  const { t } = useLingui();

  return (
    <div className='flex flex-col gap-2'>
      <h3>{t`Welcome Protected: ${auth?.user.name}`}</h3>
      {auth?.user.permissions.showTodo && (
        <TodoList todoCollection={collections.todo} />
      )}
    </div>
  );
}
