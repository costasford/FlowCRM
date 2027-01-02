import { useEffect } from 'react';

/**
 * Names the browser tab while this is on screen, then puts the old name back.
 * It also tells a screen reader which page this is. Does nothing until there
 * is a name.
 */
export const usePageTitle = (name) => {
  useEffect(() => {
    if (!name) return undefined;
    const previous = document.title;
    document.title = `${name} · FlowCRM`;
    return () => { document.title = previous; };
  }, [name]);
};

export default usePageTitle;
