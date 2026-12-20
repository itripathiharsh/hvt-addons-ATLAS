/** Skeleton while a page in the app loads. Shapes match the page header, stats strip and a card. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="page-head">
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="skel" style={{ width: 220, height: 24 }} />
          <div className="skel" style={{ width: 360, height: 14 }} />
        </div>
        <div className="skel" style={{ width: 110, height: 34, borderRadius: 9 }} />
      </div>
      <div className="stats">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="stat" style={{ display: 'grid', gap: 10 }}>
            <div className="skel" style={{ width: '60%', height: 12 }} />
            <div className="skel" style={{ width: '40%', height: 26 }} />
            <div className="skel" style={{ width: '70%', height: 10 }} />
          </div>
        ))}
      </div>
      <div className="two-col" style={{ marginTop: 16 }}>
        <div className="card" style={{ padding: 18, display: 'grid', gap: 12 }}>
          <div className="skel" style={{ width: 160, height: 14 }} />
          <div className="skel" style={{ width: '100%', height: 180 }} />
        </div>
        <div className="card" style={{ padding: 18, display: 'grid', gap: 12 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skel" style={{ width: `${90 - i * 9}%`, height: 12 }} />
          ))}
        </div>
      </div>
    </div>
  );
}
