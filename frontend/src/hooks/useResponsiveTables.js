import { useEffect } from 'react';

/**
 * A table that does not fit its space is shown as labelled cards, one per row (see index.css).
 * Each cell is given its column heading for the label.
 */
export function useResponsiveTables(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const label = () => {
      for (const table of root.querySelectorAll('table')) {
        const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map((th) => th.textContent.trim());
        if (!heads.length) continue;
        for (const row of table.querySelectorAll('tbody tr, tfoot tr')) {
          let column = 0;
          for (const cell of row.cells) {
            const text = heads[column] ?? '';
            if (cell.dataset.label !== text) cell.dataset.label = text;
            column += cell.colSpan;
          }
        }
        // Measure as a table, then switch to cards only if it is too wide.
        table.classList.remove('as-cards');
        const wrap = table.parentElement;
        if (wrap.clientWidth && (window.innerWidth < 640 || table.scrollWidth > wrap.clientWidth + 1)) table.classList.add('as-cards');
      }
    };
    label();
    // Only `style` changes are watched (a tab being shown again), so labelling does not retrigger itself.
    const observer = new MutationObserver(label);
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] });
    let width = 0;
    const resize = window.ResizeObserver && new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) < 1) return;
      width = entry.contentRect.width;
      label();
    });
    resize?.observe(root);
    // Tables inside a closed section have no width until it opens.
    root.addEventListener('toggle', label, true);
    return () => {
      observer.disconnect();
      resize?.disconnect();
      root.removeEventListener('toggle', label, true);
    };
  }, [ref]);
}
