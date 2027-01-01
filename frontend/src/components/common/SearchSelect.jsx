import React, { useEffect, useId, useRef, useState } from 'react';

/**
 * A form control for choosing one record from a list too long for a dropdown:
 * type to search the server, then pick with the mouse or the arrow keys.
 *
 *   value          the chosen record's id, or ''
 *   selectedLabel  what to show for `value` before anything has been picked
 *                  here, e.g. the name already saved on the record being edited
 *   search(term)   async; returns the matching records
 *   getLabel(item), getDetail(item)   main text, and optional grey text
 *   onChange(id, item)                ('', null) when it is cleared
 *
 * Text that was typed but not picked is put back on leaving the field, so what
 * is shown is always what will be saved.
 */
const SearchSelect = ({
  label, value, selectedLabel = '', search, getLabel = (item) => item.name, getDetail, onChange,
  required, hint, placeholder = 'Type to search…', disabled, className = ''
}) => {
  const id = useId();
  const [picked, setPicked] = useState(null); // { id, label } chosen in this control
  const [term, setTerm] = useState(null); // text being typed; null when not searching
  const [options, setOptions] = useState([]);
  const [answered, setAnswered] = useState(null); // the search `options` belong to; null before the first answer
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const searchRef = useRef(search);
  const listRef = useRef(null);
  useEffect(() => { searchRef.current = search; });

  const open = term !== null;
  const currentLabel = !value ? '' : picked?.id === value ? picked.label : selectedLabel;
  // Opening the list on the current choice shows everyone, not just that person.
  const query = !open || term === currentLabel ? '' : term.trim();

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const items = await searchRef.current(query);
        if (cancelled) return;
        setOptions(items);
        setActive(items.length > 0 && query ? 0 : -1);
        setAnswered(query);
        setFailed(false);
      } catch {
        if (!cancelled) { setOptions([]); setFailed(true); }
      }
    }, query ? 200 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, query]);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const close = () => { setTerm(null); setOptions([]); setActive(-1); setAnswered(null); setFailed(false); };
  const choose = (item) => {
    setPicked({ id: item.id, label: getLabel(item) });
    onChange(item.id, item);
    close();
  };
  const leave = () => {
    // Emptying the box means "nobody"; anything else unpicked is discarded.
    if (term === '' && value) onChange('', null);
    close();
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setTerm(currentLabel); return; }
      if (options.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + options.length + (index < 0 && step < 0 ? 1 : 0)) % options.length);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault(); // never submits the form half way through a search
      // Not while the list still shows the answer to an earlier search.
      if (options[active] && answered === query) choose(options[active]);
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation(); // close the list, not the dialog around it
      event.nativeEvent.stopImmediatePropagation();
      close();
    }
  };

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label}{required && <span className="text-red-600" aria-hidden="true"> *</span>}
      </label>
      <input
        id={id} type="text" role="combobox" autoComplete="off" className="input-field"
        aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        required={required} disabled={disabled} placeholder={placeholder}
        value={open ? term : currentLabel}
        onFocus={(event) => event.target.select()}
        onClick={() => { if (!open) setTerm(currentLabel); }}
        onChange={(event) => setTerm(event.target.value)}
        onBlur={leave}
        onKeyDown={onKeyDown}
      />
      {open && (
        // Floats over the form. If it pushed the form down, closing it on the way
        // to the Save button would move the button out from under the click.
        // Pressing anything in it, the scrollbar included, keeps focus in the box,
        // so the list does not close first. tabIndex keeps it out of the Tab order:
        // browsers otherwise stop at anything that scrolls.
        <div tabIndex={-1} onMouseDown={(event) => event.preventDefault()}
          className="absolute z-20 left-0 right-0 mt-1 border border-gray-200 rounded-lg bg-white shadow-lg max-h-48 overflow-y-auto">
          <ul id={`${id}-list`} role="listbox" aria-label={label} ref={listRef}>
            {options.map((item, index) => (
              <li
                key={item.id} id={`${id}-${index}`} role="option" aria-selected={index === active}
                className={`px-3 py-2 text-sm cursor-pointer ${index === active ? 'bg-blue-50 text-blue-900' : 'text-gray-900 hover:bg-gray-50'}`}
                onClick={() => choose(item)}
              >
                {getLabel(item)}
                {getDetail?.(item) && <span className="ml-2 text-gray-500">{getDetail(item)}</span>}
              </li>
            ))}
          </ul>
          {options.length === 0 && (
            <p className="px-3 py-2 text-sm text-gray-500" role="status">
              {failed ? 'The list could not be loaded.' : answered === query ? 'No matches.' : 'Searching…'}
            </p>
          )}
        </div>
      )}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
};

export default SearchSelect;
