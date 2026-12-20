/** Skeleton shown while a page's numbers are worked out on the server. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="page-head">
        <div className="stack" style={{ gap: 8 }}>
          <div className="sk" style={{ width: 220, height: 22 }} />
          <div className="sk" style={{ width: 420, maxWidth: "70vw", height: 14 }} />
        </div>
        <div className="row">
          <div className="sk" style={{ width: 110, height: 32 }} />
          <div className="sk" style={{ width: 120, height: 32 }} />
        </div>
      </div>
      <div className="grid dash-top">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card stack" style={{ height: 300 }}>
            <div className="sk" style={{ width: 90, height: 14 }} />
            <div className="sk" style={{ width: "60%", height: 36, marginTop: 12 }} />
            <div className="sk" style={{ width: "100%", height: 6, marginTop: 8 }} />
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="sk" style={{ width: `${90 - j * 12}%`, height: 12 }} />
            ))}
          </div>
        ))}
      </div>
      <div className="grid dash-mid" style={{ marginTop: 16 }}>
        <div className="card" style={{ height: 300 }}><div className="sk" style={{ width: "100%", height: "100%" }} /></div>
        <div className="card stack" style={{ height: 300 }}>
          {[0, 1, 2, 3, 4, 5].map((j) => (
            <div key={j} className="sk" style={{ width: "100%", height: 20 }} />
          ))}
        </div>
      </div>
    </div>
  );
}
