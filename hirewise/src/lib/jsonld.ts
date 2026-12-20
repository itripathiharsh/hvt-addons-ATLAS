import type { Job, Organisation } from './types';

const TYPE: Record<Job['employment_type'], string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  intern: 'INTERN',
  contract: 'CONTRACTOR',
};

/** Google JobPosting structured data. https://developers.google.com/search/docs/appearance/structured-data/job-posting */
export function jobPostingJsonLd(job: Job, org: Organisation, url: string, logoUrl?: string) {
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: job.description_html || job.title,
    identifier: { '@type': 'PropertyValue', name: org.name, value: job.id },
    datePosted: (job.published_at ?? job.created_at).slice(0, 10),
    employmentType: TYPE[job.employment_type],
    hiringOrganization: {
      '@type': 'Organization',
      name: org.name,
      sameAs: url.split('/jobs/')[0],
      ...(logoUrl ? { logo: logoUrl } : {}),
    },
    directApply: true,
    url,
  };
  if (job.valid_through) ld.validThrough = job.valid_through;
  if (job.locations.length) {
    ld.jobLocation = job.locations.map((city) => ({
      '@type': 'Place',
      address: { '@type': 'PostalAddress', addressLocality: city, addressCountry: 'IN' },
    }));
  }
  if (job.remote) {
    ld.jobLocationType = 'TELECOMMUTE';
    ld.applicantLocationRequirements = { '@type': 'Country', name: 'India' };
  }
  if (job.show_salary && (job.salary_min_lpa != null || job.salary_max_lpa != null)) {
    const min = (job.salary_min_lpa ?? job.salary_max_lpa)! * 100_000;
    const max = (job.salary_max_lpa ?? job.salary_min_lpa)! * 100_000;
    ld.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: 'INR',
      value: { '@type': 'QuantitativeValue', minValue: min, maxValue: max, unitText: 'YEAR' },
    };
  }
  if (job.experience_min != null && job.experience_min > 0) {
    ld.experienceRequirements = { '@type': 'OccupationalExperienceRequirements', monthsOfExperience: job.experience_min * 12 };
  }
  if (job.skills.length) ld.skills = job.skills.join(', ');
  return ld;
}

/** Safe to put inside <script type="application/ld+json">. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
