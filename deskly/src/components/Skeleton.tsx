export function Skel({ w = "100%", h = 14, r }: { w?: number | string; h?: number | string; r?: number }) {
  return <span className="skel" style={{ display: "block", width: w, height: h, borderRadius: r }} aria-hidden />;
}

export function SkelList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="list-item">
          <Skel w={26} h={26} r={13} />
          <div className="grow stack-sm"><Skel w={`${60 - i * 8}%`} h={12} /><Skel w={`${40 - i * 5}%`} h={10} /></div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon && <span className="empty-ico">{icon}</span>}
      <b>{title}</b>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
