import { useState } from 'react';
import { ChipBar, EmptyState, ErrorState, PageHeader, Pager, SearchBar, adminApi, relativeTime, useAsync, usePager } from '@blooby/studio';

const LISTS = [{ id: 'open' as const, label: 'Open' }, { id: 'done' as const, label: 'Done' }];
const KIND = { failed: 'Failed', missing: 'Missing', confusing: 'Confusing' };

/** What AI agents could not do with Blooby, in their own words: `blooby report` and the report_issue tool. */
export function Reports() {
  const [status, setStatus] = useState<'open' | 'done'>('open'), [q, setQ] = useState(''), [failed, setFailed] = useState('');
  const pager = usePager();
  const { data, error, loading, reload } = useAsync(
    () => adminApi.reports({ status, q: q || undefined, limit: 30, ...(pager.cursor ? { cursor: pager.cursor } : {}) }), [status, q, pager.cursor],
  );
  const move = (id: string) => { setFailed(''); adminApi.setReportStatus(id, status === 'open' ? 'done' : 'open').then(reload, (e: Error) => setFailed(e.message)); };

  return (
    <>
      <PageHeader title="Reports" subtitle="What AI agents could not do with Blooby, in their own words.">
        <ChipBar options={LISTS} value={status} onChange={(s) => { setStatus(s); pager.reset(); }} />
        <SearchBar value={q} onChange={(v) => { setQ(v); pager.reset(); }} placeholder="Search reports" />
      </PageHeader>

      <div className="page-body">
        {loading && <div className="skeleton" style={{ height: 260 }} />}
        {(error || failed) && <ErrorState message={error ?? failed} onRetry={reload} />}
        {data && !loading && (data.items.length === 0 ? (
          <EmptyState title={q ? 'No match' : status === 'open' ? 'Nothing reported' : 'Nothing done yet'}
            note={q ? `Nothing matches “${q}”.` : 'When an agent cannot do something from the command line or over MCP, it says so here.'} />
        ) : data.items.map((r) => (
          <article key={r.id} className="panel-block report">
            <header>
              <span className="tag" data-kind={r.kind}>{KIND[r.kind]}</span>
              <h2 className="block-title">{r.title}</h2>
              <button className="btn tonal sm" onClick={() => move(r.id)} title={status === 'open' ? 'Take it off this list' : 'Put it back on the open list'}>{status === 'open' ? 'Mark as done' : 'Open again'}</button>
            </header>
            <dl><dt>Wanted to</dt><dd>{r.goal}</dd><dt>What happened</dt><dd>{r.description}</dd></dl>
            <p className="report-from">{[r.agent ?? 'An agent', r.source === 'mcp' ? 'over MCP' : 'on the command line', r.version && `version ${r.version}`, r.system, relativeTime(Date.parse(r.createdAt))].filter(Boolean).join(' · ')}</p>
          </article>
        )))}
        {data && !loading && <Pager pager={pager} nextCursor={data.nextCursor} />}
      </div>
    </>
  );
}
