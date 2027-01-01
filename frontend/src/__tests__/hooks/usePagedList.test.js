import { renderHook, act, waitFor } from '@testing-library/react';
import { usePagedList } from '../../hooks/usePagedList';

const answer = (ids, page = 1, totalPages = 1) => ({
  rows: ids.map((id) => ({ id })),
  pagination: { currentPage: page, totalPages, totalCount: 40, limit: 20 }
});
const ids = (result) => result.current.items.map((row) => row.id);

describe('usePagedList', () => {
  test('loads page 1, leaving empty filters out of the request', async () => {
    const fetchPage = jest.fn().mockResolvedValue(answer([1, 2]));
    const { result } = renderHook(() => usePagedList(fetchPage, { search: '  ', status: 'open' }, { key: 'rows' }));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(ids(result)).toEqual([1, 2]));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'open' });
  });

  test('changing a filter goes back to page 1 with a single request', async () => {
    const fetchPage = jest.fn().mockResolvedValue(answer([1], 1, 2));
    const { result, rerender } = renderHook(({ status }) => usePagedList(fetchPage, { status }, { key: 'rows' }), { initialProps: { status: 'open' } });
    await waitFor(() => expect(ids(result)).toEqual([1]));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(fetchPage).toHaveBeenLastCalledWith({ page: 2, limit: 20, status: 'open' }));

    fetchPage.mockClear();
    rerender({ status: 'done' });
    await waitFor(() => expect(fetchPage).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'done' }));
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  test('a slow answer to an old search does not replace a newer one', async () => {
    const waiting = {};
    const fetchPage = jest.fn(({ search }) => new Promise((resolve) => { waiting[search] = resolve; }));
    const { result, rerender } = renderHook(({ search }) => usePagedList(fetchPage, { search }, { key: 'rows' }), { initialProps: { search: 'a' } });
    rerender({ search: 'ab' });

    await act(async () => waiting.ab(answer([2])));
    await act(async () => waiting.a(answer([1])));
    expect(ids(result)).toEqual([2]);
  });

  test('steps back when the page it was on has emptied', async () => {
    let removed = false;
    const fetchPage = jest.fn(async ({ page }) => (page === 2 && removed ? answer([], 2, 1) : answer([page], page, removed ? 1 : 2)));
    const { result } = renderHook(() => usePagedList(fetchPage, {}, { key: 'rows' }));
    await waitFor(() => expect(ids(result)).toEqual([1]));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(ids(result)).toEqual([2]));

    removed = true;
    fetchPage.mockClear();
    await act(async () => { await result.current.reload(); });
    expect(ids(result)).toEqual([1]); // no old rows once the reload is over
    expect(result.current.page).toBe(1);
    expect(fetchPage.mock.calls.map(([{ page }]) => page)).toEqual([2, 1]);

    removed = false;
    act(() => result.current.setPage(2));
    await waitFor(() => expect(ids(result)).toEqual([2]));
    act(() => result.current.setPage(1));
    await waitFor(() => expect(ids(result)).toEqual([1]));
  });

  test('a filter changed after stepping back to page 1 still loads', async () => {
    let removed = false;
    const fetchPage = jest.fn(async ({ page, status }) => (page === 2 && removed ? answer([], 2, 1) : answer([status === 'done' ? 9 : page], page, 2)));
    const { result, rerender } = renderHook(({ status }) => usePagedList(fetchPage, { status }, { key: 'rows' }), { initialProps: { status: 'open' } });
    await waitFor(() => expect(ids(result)).toEqual([1]));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(ids(result)).toEqual([2]));
    removed = true;
    await act(async () => { await result.current.reload(); });

    rerender({ status: 'done' });
    await waitFor(() => expect(ids(result)).toEqual([9]));
  });

  test('a reload started under old filters and an old page asks for what is on screen now', async () => {
    const fetchPage = jest.fn().mockResolvedValue(answer([1], 1, 3));
    const { result, rerender } = renderHook(({ status }) => usePagedList(fetchPage, { status }, { key: 'rows' }), { initialProps: { status: 'open' } });
    await waitFor(() => expect(ids(result)).toEqual([1]));
    const reloadAfterSave = result.current.reload; // what a save in progress is holding

    rerender({ status: 'done' });
    act(() => result.current.setPage(2));
    await act(async () => { await reloadAfterSave(); });
    expect(fetchPage).toHaveBeenLastCalledWith({ page: 2, limit: 20, status: 'done' });
  });

  test('reports a failure, and recovers on reload', async () => {
    const fetchPage = jest.fn().mockRejectedValueOnce({ response: { data: { error: 'Server is restarting' } } }).mockResolvedValue(answer([1]));
    const { result } = renderHook(() => usePagedList(fetchPage, {}, { key: 'rows' }));
    await waitFor(() => expect(result.current.error).toBe('Server is restarting'));
    expect(result.current.loading).toBe(false);

    await act(async () => { await result.current.reload(); });
    expect(result.current.error).toBe('');
    expect(ids(result)).toEqual([1]);
  });
});
