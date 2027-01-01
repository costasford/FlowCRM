import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SearchSelect from '../../components/common/SearchSelect';
import Pagination from '../../components/common/Pagination';

const PEOPLE = [{ id: '1', name: 'Dana Whitfield' }, { id: '2', name: 'Dan Ortiz' }, { id: '3', name: 'Olive Park' }];
const search = jest.fn(async (term) => PEOPLE.filter((person) => person.name.toLowerCase().includes(term.toLowerCase())));
const onChange = jest.fn();
const onSubmit = jest.fn((event) => event.preventDefault());

const Form = ({ initial = '', selectedLabel, required }) => {
  const [value, setValue] = useState(initial);
  return (
    <form onSubmit={onSubmit}>
      <SearchSelect label="Tenant" value={value} selectedLabel={selectedLabel} search={search} required={required}
        onChange={(id, item) => { onChange(id, item); setValue(id); }} />
    </form>
  );
};
const box = () => screen.getByRole('combobox', { name: /Tenant/ });
const type = (text) => fireEvent.change(box(), { target: { value: text } });

describe('SearchSelect', () => {
  beforeEach(() => jest.clearAllMocks());

  test('searches as you type and picks with a click', async () => {
    render(<Form />);
    type('dan');
    fireEvent.click(await screen.findByRole('option', { name: 'Dana Whitfield' }));

    expect(onChange).toHaveBeenCalledWith('1', PEOPLE[0]);
    expect(box()).toHaveValue('Dana Whitfield');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  test('picks with the arrow keys and Enter, without submitting the form', async () => {
    render(<Form />);
    type('dan');
    await screen.findByRole('option', { name: 'Dan Ortiz' });
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    fireEvent.keyDown(box(), { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('2', PEOPLE[1]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('Enter does nothing until the list matches what was typed', async () => {
    render(<Form />);
    fireEvent.click(box());
    await screen.findByRole('option', { name: 'Olive Park' });
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    type('ortiz');
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('2', PEOPLE[1]);
  });

  test('pressing the scrollbar keeps the list open, and Tab does not stop at the list', async () => {
    render(<Form />);
    await type('x');
    const scroller = screen.getByRole('listbox').parentElement;

    // Cancelling the press is what keeps focus in the box, so nothing closes.
    expect(fireEvent.mouseDown(scroller)).toBe(false);
    expect(scroller).toHaveAttribute('tabindex', '-1');
  });

  test('opening it on a saved choice lists everyone', async () => {
    render(<Form initial="3" selectedLabel="Olive Park" />);
    fireEvent.click(box());
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
  });

  test('shows the saved name, and puts it back if a search is abandoned', async () => {
    render(<Form initial="9" selectedLabel="Saved Person" />);
    expect(box()).toHaveValue('Saved Person');
    type('nobody');
    await screen.findByText('No matches.');
    fireEvent.blur(box());

    expect(box()).toHaveValue('Saved Person');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('emptying the box clears the choice', () => {
    render(<Form initial="9" selectedLabel="Saved Person" />);
    type('');
    fireEvent.blur(box());

    expect(onChange).toHaveBeenCalledWith('', null);
    expect(box()).toHaveValue('');
  });

  test('Escape closes the list but not the dialog around it', async () => {
    const closeDialog = jest.fn();
    document.addEventListener('keydown', closeDialog);
    render(<Form />);
    type('dan');
    await screen.findByRole('option', { name: 'Dan Ortiz' });
    fireEvent.keyDown(box(), { key: 'Escape' });
    document.removeEventListener('keydown', closeDialog);

    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(closeDialog).not.toHaveBeenCalled();
  });

  test('a required field stays invalid until somebody is picked', async () => {
    render(<Form required />);
    type('dan');
    await screen.findByRole('option', { name: 'Dan Ortiz' });
    fireEvent.blur(box());
    await waitFor(() => expect(box()).toBeInvalid());
  });
});

describe('Pagination', () => {
  const page = (currentPage, totalCount) => ({ currentPage, totalCount, limit: 20, totalPages: Math.ceil(totalCount / 20) });

  test('says which rows are shown and moves between pages', () => {
    const onPage = jest.fn();
    render(<Pagination pagination={page(2, 57)} onPage={onPage} noun={['task', 'tasks']} />);
    expect(screen.getByText('21–40 of 57 tasks')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPage.mock.calls).toEqual([[3], [1]]);
  });

  test('one page shows only the count; an empty list shows nothing', () => {
    const { container, rerender } = render(<Pagination pagination={page(1, 1)} noun={['property', 'properties']} />);
    expect(screen.getByText('1 property')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<Pagination pagination={page(1, 0)} />);
    expect(container).toBeEmptyDOMElement();
  });
});
