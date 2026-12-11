/** The page's styles, kept beside the components that use the class names. */
export const styles = `
.market { display: flex; flex-direction: column; gap: 12px; padding: 12px 0; }
.market-search { display: flex; align-items: flex-end; gap: 8px; }
.market-search > :first-child { flex: 1 1 auto; min-width: 0; }
.market-tabs { display: flex; gap: 4px; }
.market-sort { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.market-sort > :first-child { margin-right: 2px; }
.market-stats { font-size: 11px; opacity: 0.6; font-variant-numeric: tabular-nums; }
.market-note { margin: 0; font-size: 12px; opacity: 0.7; }
.market-error {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; border: 1px solid currentColor; border-radius: 6px; font-size: 12px;
}
.market-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.market-item { padding: 10px 12px; border: 1px solid rgba(127,127,127,0.25); border-radius: 8px; }
.market-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.market-name { font-family: var(--font-mono, monospace); font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.market-version { font-size: 11px; opacity: 0.6; }
.market-badge {
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em;
  padding: 1px 6px; border: 1px solid rgba(127,127,127,0.4); border-radius: 999px; opacity: 0.8;
}
.market-description { margin: 4px 0 8px; font-size: 12px; line-height: 1.45; opacity: 0.8; }
.market-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.market-date { font-size: 11px; opacity: 0.55; }
.market-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.market-more { display: flex; justify-content: center; }
`
