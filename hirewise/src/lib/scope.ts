import { db } from './db';
import type { Session } from './auth';
import type { Applicant, Job } from './types';

/** Hiring managers only see their own jobs and candidates. */
export async function visibleJobs(session: Session): Promise<Job[]> {
  const jobs = await db().list('jobs', { org_id: session.org.id }, { orderBy: 'created_at', desc: true });
  return session.role === 'hiring_manager' ? jobs.filter((j) => j.hiring_manager_id === session.person.id) : jobs;
}

export async function visibleApplicants(session: Session, jobs?: Job[]): Promise<Applicant[]> {
  const js = jobs ?? (await visibleJobs(session));
  const ids = new Set(js.map((j) => j.id));
  const all = await db().list('applicants', { org_id: session.org.id }, { orderBy: 'created_at', desc: true });
  return all.filter((a) => ids.has(a.job_id));
}
