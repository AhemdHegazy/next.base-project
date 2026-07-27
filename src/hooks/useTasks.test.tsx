import { ReactNode } from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import * as gateway from '@/services/tasksGateway';
import { useDeleteTask } from './useTasks';
import type { Task, TaskListResponse } from '@/types/task';

vi.mock('@/services/tasksGateway');

const taskOne = { id: 'task-1', title: 'Keep task' } as Task;
const taskTwo = { id: 'task-2', title: 'Delete task' } as Task;

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return { queryClient, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useDeleteTask', () => {
  it('removes deleted tasks from cached paginated lists and decrements totals', async () => {
    const { queryClient, wrapper } = setup();
    const key = ['tasks', 'list', { project_id: 'project-1', page: 1, per_page: 25 }];
    const cached: TaskListResponse = {
      data: [taskOne, taskTwo],
      meta: {
        page: 1,
        per_page: 25,
        total: 2,
        last_page: 1,
      },
    };

    queryClient.setQueryData(key, cached);
    vi.mocked(gateway.deleteTask).mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteTask(), { wrapper });
    result.current.mutate('task-2');

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(queryClient.getQueryData<TaskListResponse>(key)).toEqual({
      data: [taskOne],
      meta: {
        page: 1,
        per_page: 25,
        total: 1,
        last_page: 1,
      },
    });
  });

  it('keeps cached tasks visible when deletion fails', async () => {
    const { queryClient, wrapper } = setup();
    const key = ['tasks', 'list', { page: 1, per_page: 25 }];
    const cached: TaskListResponse = {
      data: [taskTwo],
      meta: {
        page: 1,
        per_page: 25,
        total: 1,
        last_page: 1,
      },
    };

    queryClient.setQueryData(key, cached);
    vi.mocked(gateway.deleteTask).mockRejectedValue(new Error('Forbidden'));

    const { result } = renderHook(() => useDeleteTask(), { wrapper });
    result.current.mutate('task-2');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(queryClient.getQueryData<TaskListResponse>(key)).toEqual(cached);
  });
});
