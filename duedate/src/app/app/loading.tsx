/** Skeleton shown while a page in the app loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div style={{ display: 'grid', gap: 10, marginBottom: 24 }}>
        <div className="skeleton" style={{ width: 180, height: 12 }} />
        <div className="skeleton" style={{ width: 340, height: 34 }} />
        <div className="skeleton" style={{ width: 'min(520px, 90%)', height: 14 }} />
      </div>
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kpi"><div className="skeleton" style={{ width: 90, height: 12 }} /><div className="skeleton" style={{ width: 54, height: 40 }} /><div className="skeleton" style={{ width: 120, height: 10 }} /></div>
        ))}
      </div>
      <div className="dash">
        <div className="panel">
          <div className="panel-head"><div className="skeleton" style={{ width: 90, height: 14 }} /></div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 90px', gap: 16, padding: '14px 18px', borderBottom: '1px solid var(--line-2)' }}>
              <div className="skeleton" style={{ height: 22 }} /><div className="skeleton" style={{ height: 14, alignSelf: 'center' }} /><div className="skeleton" style={{ height: 20, borderRadius: 999 }} />
            </div>
          ))}
        </div>
        <div className="panel" style={{ padding: 18, display: 'grid', gap: 12 }}>
          <div className="skeleton" style={{ width: 112, height: 112, borderRadius: '50%' }} />
          <div className="skeleton" style={{ height: 14 }} /><div className="skeleton" style={{ height: 14, width: '70%' }} />
        </div>
      </div>
    </div>
  );
}
