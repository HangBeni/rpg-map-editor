import { useLingui } from '@lingui/react/macro';
import { useLiveQuery } from '@tanstack/react-db';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import type { TodoCollection } from '@/collections/todo';
import { addTodo, removeTodo, toggleTodo } from '@/collections/todo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';

export function TodoList({
  todoCollection,
}: {
  todoCollection: TodoCollection;
}) {
  const [inputValue, setInputValue] = useState('');
  const { data: todos } = useLiveQuery(todoCollection);

  const { t } = useLingui();

  const completedCount = todos?.filter((todo) => todo.completed).length ?? 0;
  const totalCount = todos?.length ?? 0;

  const onCreateTodo = async () => {
    if (!inputValue.trim()) {
      return;
    }

    await addTodo(todoCollection, inputValue.trim());
    setInputValue('');
  };

  return (
    <div className='mx-auto w-1/3 max-w-2xl px-4 py-8'>
      <Card className='mb-6 p-6 shadow-sm'>
        <div className='flex gap-3'>
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyUp={(e) => {
              if (e.key === 'Enter') {
                void onCreateTodo();
              }
            }}
            placeholder={t`Add a new task...`}
            className='flex-1 border-2 transition-colors focus:border-accent'
          />
          <Button onClick={() => void onCreateTodo()} className='px-4'>
            <Plus className='h-4 w-4' />
          </Button>
        </div>
      </Card>

      {totalCount > 0 && (
        <div className='mb-6 text-center'>
          <p className='text-muted-foreground'>
            {t`${completedCount} of ${totalCount} tasks completed`}
          </p>
        </div>
      )}

      <div className='space-y-3'>
        {todos?.length === 0 ? (
          <Card className='p-8 text-center'>
            <p className='text-lg text-muted-foreground'>{t`No tasks yet`}</p>
            <p className='mt-2 text-muted-foreground text-sm'>
              {t`Add your first task above to get started`}
            </p>
          </Card>
        ) : (
          todos?.map((todo) => (
            <Card
              key={todo.id}
              className='cursor-pointer p-4 transition-all duration-200 hover:scale-[1.01] hover:shadow-md'>
              <div className='flex items-center gap-3'>
                <Checkbox
                  checked={todo.completed}
                  onCheckedChange={() => {
                    void toggleTodo(todoCollection, todo.id, !todo.completed);
                  }}
                  className='h-5 w-5 border-2 border-muted-foreground transition-colors hover:border-primary data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground'
                />
                <span
                  className={cn(
                    'flex-1 text-balance text-foreground',
                    todo.completed && 'text-muted-foreground line-through'
                  )}>
                  {todo.value}
                </span>
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => {
                    void removeTodo(todoCollection, todo.id);
                  }}
                  className='text-destructive hover:bg-destructive/10 hover:text-destructive'>
                  <Trash2 className='h-4 w-4' />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      <Button
        onClick={() => void onCreateTodo()}
        className='fixed right-6 bottom-6 h-14 w-14 rounded-full bg-accent text-accent-foreground shadow-lg hover:bg-accent/90 md:hidden'>
        <Plus className='h-6 w-6' />
      </Button>
    </div>
  );
}
