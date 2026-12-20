export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ width: 180, height: 22, marginBottom: 10 }} />
      <div className="skel" style={{ width: 340, maxWidth: "80%", height: 14, marginBottom: 28 }} />
      <div className="grid-main">
        <div className="card">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="li" style={{ borderTop: i ? "1px solid var(--line)" : 0 }}>
              <div className="skel" style={{ width: 26, height: 26, borderRadius: 7 }} />
              <div className="li-main">
                <div className="skel" style={{ width: "40%", height: 12, marginBottom: 8 }} />
                <div className="skel" style={{ width: "85%", height: 12 }} />
              </div>
            </div>
          ))}
        </div>
        <div className="card card-pad">
          <div className="skel" style={{ width: "50%", height: 12, marginBottom: 12 }} />
          <div className="skel" style={{ width: "30%", height: 26 }} />
        </div>
      </div>
    </div>
  );
}
