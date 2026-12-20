import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { leaderboard } from '@/lib/services/referrals';
import { formatDate, initials } from '@/lib/format';
import { Icon } from '@/components/brand';
import { EmptyState, PageHead } from '@/components/ui';

export default async function Leaderboard() {
  const session = await requireSession();
  if (!session.org.leaderboard_enabled) redirect('/app/referrals/mine');
  const board = await leaderboard(session.org.id);
  const [a, b, c] = board.rows;
  const podium = [
    { r: b, rank: 2 },
    { r: a, rank: 1 },
    { r: c, rank: 3 },
  ];
  const maxRefs = Math.max(1, ...board.rows.map((r) => r.referrals));
  return (
    <>
      <PageHead title="Leaderboard" sub={`${board.quarter.label} · ${formatDate(board.quarter.start)} to ${formatDate(board.quarter.end)}. Ranked by hires, then by referrals.`}>
        <Link href="/app/referrals/mine#refer" className="btn btn-primary">
          <Icon name="plus" size={15} /> Refer someone
        </Link>
      </PageHead>
      {board.rows.length > 0 && (
        <div className="podium rise rise-1" style={{ maxWidth: 760, marginBottom: 16 }}>
          {podium.map(({ r, rank }) =>
            r ? (
              <div key={r.personId} className={rank === 1 ? 'first' : ''} style={{ minHeight: rank === 1 ? 196 : 164, alignContent: 'end' }}>
                <div className="rank">{rank}</div>
                <div className="avatar avatar-lg" style={{ margin: '8px 0 4px' }}>
                  {initials(r.name)}
                </div>
                <b style={{ fontWeight: 600 }}>{r.name}</b>
                <div className="stat-line">
                  {r.hires} hired · {r.referrals} referred
                </div>
              </div>
            ) : (
              <div key={rank} style={{ minHeight: 120, borderStyle: 'dashed', background: 'transparent' }} aria-hidden />
            ),
          )}
        </div>
      )}
      <div className="card rise rise-2" style={{ overflow: 'hidden' }}>
        {board.rows.length === 0 ? (
          <EmptyState icon={<Icon name="trophy" size={18} />} title="Nobody yet this quarter" body="The first referral of the quarter puts you at the top.">
            <Link href="/app/referrals/mine#refer" className="btn btn-ghost btn-sm">
              Refer someone
            </Link>
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 56 }}>Rank</th>
                  <th>Name</th>
                  <th>Team</th>
                  <th className="r">Hires</th>
                  <th>Referrals</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((r, i) => (
                  <tr key={r.personId} style={r.personId === session.person.id ? { background: 'var(--lilac-50)' } : undefined}>
                    <td className="tnum muted">{i + 1}</td>
                    <td>
                      <span className="row" style={{ gap: 10 }}>
                        <span className="avatar avatar-sm">{initials(r.name)}</span>
                        <span style={{ fontWeight: 550 }}>{r.name}</span>
                        {r.personId === session.person.id && <span className="badge badge-violet">You</span>}
                      </span>
                    </td>
                    <td className="secondary">{r.department ?? '—'}</td>
                    <td className="r tnum" style={{ fontWeight: 600 }}>
                      {r.hires}
                    </td>
                    <td style={{ width: '32%' }}>
                      <div className="row" style={{ gap: 10 }}>
                        <div className="lb-bar" style={{ flex: 1 }}>
                          <i style={{ width: `${(r.referrals / maxRefs) * 100}%`, animationDelay: `${i * 50}ms` }} />
                        </div>
                        <span className="tnum" style={{ width: 20, textAlign: 'right' }}>
                          {r.referrals}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
