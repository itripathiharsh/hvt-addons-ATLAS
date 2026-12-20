import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HIRING_ROLES, JOB_EDIT_ROLES, can, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { htmlToText } from '@/lib/format';
import { Icon } from '@/components/brand';
import { SubmitButton } from '@/components/client';
import { addQuestion, deleteQuestion, saveJob } from '../../actions';
import type { Job } from '@/lib/types';

export default async function JobEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const session = await requireRole(HIRING_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'new';
  const job: Job | null = isNew ? null : await db().get('jobs', id);
  if (!isNew && (!job || job.org_id !== session.org.id)) notFound();
  if (session.role === 'hiring_manager' && (isNew || job?.hiring_manager_id !== session.person.id)) notFound();
  const editable = can(session, JOB_EDIT_ROLES);
  const questions = job ? (await db().list('screening_questions', { job_id: job.id })).sort((a, b) => a.position - b.position) : [];
  const memberships = await db().list('memberships', { org_id: session.org.id });
  const people = await db().list('people');
  const managers = memberships
    .filter((m) => ['hiring_manager', 'admin', 'owner', 'recruiter'].includes(m.role))
    .map((m) => people.find((p) => p.id === m.person_id)!)
    .filter(Boolean);
  const daysLeft = job?.valid_through ? Math.max(0, Math.round((Date.parse(job.valid_through) - Date.now()) / 86_400_000)) : '';

  return (
    <>
      <Link href="/app/jobs" className="back-link">
        <Icon name="arrowLeft" size={14} /> Jobs
      </Link>
      <div className="page-head rise">
        <div>
          <h1>{isNew ? 'New job' : job!.title}</h1>
          <p>{job?.external_ref ? `Synced from Atlas (${job.external_ref}). Changes made in Atlas will overwrite these fields.` : 'Write it like you’d explain the role to a friend.'}</p>
        </div>
        {job && job.status !== 'draft' && (
          <div className="actions">
            <a className="btn btn-ghost" target="_blank" rel="noopener" href={`/c/${session.org.slug}/jobs/${job.slug}`}>
              <Icon name="external" size={14} /> View on careers site
            </a>
          </div>
        )}
      </div>
      {sp.saved && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}>
          <Icon name="check" size={16} /> Saved. {job?.status === 'published' ? 'The careers site is up to date.' : ''}
        </div>
      )}
      {sp.error === 'title' && <div className="alert alert-error" style={{ marginBottom: 14 }}>A job needs a title.</div>}

      <form action={saveJob} className="two-col">
        <input type="hidden" name="id" value={job?.id ?? ''} />
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}>
          <div className="card form-section rise rise-1">
            <label className="field">
              <span>Title</span>
              <input className="input" name="title" defaultValue={job?.title} required placeholder="e.g. Senior Backend Engineer" />
            </label>
            <div className="grid-2">
              <label className="field">
                <span>Department</span>
                <input className="input" name="department" defaultValue={job?.department} placeholder="Engineering" />
              </label>
              <label className="field">
                <span>Level <span className="hint">used by bonus rules</span></span>
                <input className="input" name="level" defaultValue={job?.level ?? ''} placeholder="Senior" />
              </label>
            </div>
            <label className="field">
              <span>Description</span>
              <textarea className="textarea" name="description" defaultValue={job ? htmlToText(job.description_html) : ''} style={{ minHeight: 320 }} />
              <span className="hint">Blank line = new paragraph. Start a line with “## ” for a heading and “- ” for a bullet.</span>
            </label>
            <label className="field">
              <span>Must-have skills <span className="hint">comma separated</span></span>
              <input className="input" name="skills" defaultValue={job?.skills.join(', ')} placeholder="Go, PostgreSQL" />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}>
          <div className="card form-section rise rise-2">
            <label className="field">
              <span>Status</span>
              <select className="select" name="status" defaultValue={job?.status ?? 'draft'}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="paused">Paused</option>
                <option value="closed">Closed</option>
              </select>
            </label>
            <label className="field">
              <span>Type</span>
              <select className="select" name="employment_type" defaultValue={job?.employment_type ?? 'full_time'}>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="intern">Internship</option>
                <option value="contract">Contract</option>
              </select>
            </label>
            <label className="field">
              <span>Locations <span className="hint">comma separated</span></span>
              <input className="input" name="locations" defaultValue={job?.locations.join(', ')} placeholder="Pune, Bengaluru" />
            </label>
            <label className="check">
              <input type="checkbox" name="remote" defaultChecked={job?.remote} /> Open to remote in India
            </label>
            <div className="grid-2">
              <label className="field">
                <span>Experience from (yrs)</span>
                <input className="input" type="number" name="experience_min" min={0} defaultValue={job?.experience_min ?? ''} />
              </label>
              <label className="field">
                <span>to (yrs)</span>
                <input className="input" type="number" name="experience_max" min={0} defaultValue={job?.experience_max ?? ''} />
              </label>
            </div>
            <div className="grid-2">
              <label className="field">
                <span>Salary from (₹ LPA)</span>
                <input className="input" type="number" step="0.1" name="salary_min_lpa" min={0} defaultValue={job?.salary_min_lpa ?? ''} />
              </label>
              <label className="field">
                <span>to (₹ LPA)</span>
                <input className="input" type="number" step="0.1" name="salary_max_lpa" min={0} defaultValue={job?.salary_max_lpa ?? ''} />
              </label>
            </div>
            <label className="check">
              <input type="checkbox" name="show_salary" defaultChecked={job ? job.show_salary : true} /> Show salary on the careers site
            </label>
            <label className="field">
              <span>Hiring manager</span>
              <select className="select" name="hiring_manager_id" defaultValue={job?.hiring_manager_id ?? ''}>
                <option value="">None</option>
                {managers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Accept applications for (days)</span>
              <input className="input" type="number" name="valid_days" min={1} max={365} defaultValue={daysLeft} placeholder="e.g. 45" />
              <span className="hint">Sets validThrough for Google Jobs. Leave empty for no end date.</span>
            </label>
            {editable && <SubmitButton>{isNew ? 'Create job' : 'Save changes'}</SubmitButton>}
          </div>
        </fieldset>
      </form>

      {job && (
        <div className="card form-section rise rise-3" id="questions" style={{ marginTop: 16 }}>
          <h2>Screening questions</h2>
          {questions.length === 0 && <p className="muted">No questions yet. Notice period and CTC are always asked.</p>}
          {questions.map((q) => (
            <div key={q.id} className="between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)' }}>
              <div>
                <div style={{ fontWeight: 560 }}>{q.label}</div>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {q.kind.replace('_', '/')}
                  {q.options.length ? ` · ${q.options.join(' / ')}` : ''}
                  {q.required ? ' · required' : ''}
                  {q.knockout ? ` · flags when ${q.knockout.op === 'gt' ? '>' : q.knockout.op === 'lt' ? '<' : '='} ${q.knockout.value}` : ''}
                </div>
              </div>
              {editable && (
                <form action={deleteQuestion}>
                  <input type="hidden" name="id" value={q.id} />
                  <button className="btn btn-quiet btn-sm" aria-label="Remove question">
                    <Icon name="trash" size={14} />
                  </button>
                </form>
              )}
            </div>
          ))}
          {editable && (
            <form action={addQuestion} style={{ display: 'grid', gap: 12 }}>
              <input type="hidden" name="job_id" value={job.id} />
              <div className="grid-2" style={{ gridTemplateColumns: '2fr 1fr' }}>
                <input className="input" name="label" placeholder="e.g. Are you open to working from Pune?" required />
                <select className="select" name="kind" defaultValue="text">
                  <option value="text">Short text</option>
                  <option value="yes_no">Yes / no</option>
                  <option value="choice">Single choice</option>
                  <option value="number">Number</option>
                  <option value="notice_days">Notice period (days)</option>
                  <option value="ctc">CTC (₹ LPA)</option>
                </select>
              </div>
              <input className="input" name="options" placeholder="Choices, comma separated (single choice only)" />
              <div className="grid-3">
                <select className="select" name="ko_op" defaultValue="gt" aria-label="Knockout operator">
                  <option value="gt">Flag if greater than</option>
                  <option value="lt">Flag if less than</option>
                  <option value="eq">Flag if equal to</option>
                </select>
                <input className="input" name="ko_value" placeholder="Value, e.g. 90 or no (optional)" />
                <input className="input" name="ko_flag" placeholder="Flag text, e.g. Notice > 90 days" />
              </div>
              <div className="between">
                <label className="check">
                  <input type="checkbox" name="required" defaultChecked /> Required
                </label>
                <SubmitButton className="btn btn-ghost">Add question</SubmitButton>
              </div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
