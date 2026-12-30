import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { requireEnv } from '../config/require-env.js';

// Replaces ALL data with a predictable demo set. For a public demo, set ALLOW_SEED=true and your own SEED_PASSWORD.
const databaseUrl = requireEnv('DATABASE_URL');
if (!['localhost', '127.0.0.1'].includes(new URL(databaseUrl).hostname) && process.env.ALLOW_SEED !== 'true') {
  throw new Error('Refusing to seed: DATABASE_URL is not a local database.');
}

/** A small but valid one-page PDF, so resume downloads work in the demo. */
function demoPdf(lines: string[]) {
  const text = lines.map((l) => `(${l.replace(/[\\()]/g, '\\$&')}) Tj T*`).join(' ');
  const stream = `BT /F1 14 Tf 24 TL 60 760 Td ${text} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

const SKILLS = ['React', 'Node.js', 'Express', 'PostgreSQL', 'TypeScript', 'Python', 'Spark', 'Kafka', 'Docker', 'AWS'];
const COMPANIES = [
  ['Nimbus Labs', 'Bengaluru'], ['Paperkite Software', 'Pune'], ['Blue Banyan Tech', 'Hyderabad'],
  ['Tidewater Analytics', 'Chennai'], ['Copperleaf Systems', 'Mumbai'],
] as const;
const ROLES: [title: string, skills: string[], salary: number][] = [
  ['Frontend Developer', ['React', 'TypeScript'], 800_000],
  ['Backend Developer', ['Node.js', 'Express', 'PostgreSQL'], 1_000_000],
  ['Full Stack Engineer', ['React', 'Node.js', 'PostgreSQL'], 1_200_000],
  ['Data Engineer', ['Python', 'Spark', 'Kafka'], 1_400_000],
  ['DevOps Engineer', ['Docker', 'AWS'], 1_300_000],
  ['Data Analyst', ['Python', 'PostgreSQL'], 700_000],
];
const CANDIDATES = ['Asha Verma', 'Rohan Iyer', 'Meera Nair', 'Kabir Shah', 'Divya Rao', 'Arjun Das', 'Sana Khan', 'Vikas Patil'];
const LEVELS = ['Junior', '', 'Senior', 'Lead'];
const MODES = ['onsite', 'hybrid', 'remote'];
// The path each seeded application has taken; its last entry is the current status.
const PATHS = [
  ['applied'],
  ['applied', 'shortlisted'],
  ['applied', 'shortlisted', 'interview'],
  ['applied', 'rejected'],
  ['applied', 'shortlisted', 'interview', 'offered', 'hired'],
  ['applied', 'withdrawn'],
];

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

async function insert(sql: string, params: unknown[]): Promise<string> {
  const { rows } = await client.query<{ id: string }>(`${sql} RETURNING id`, params);
  return rows[0]!.id;
}

try {
  await client.query('BEGIN');
  await client.query('TRUNCATE users, companies, skills RESTART IDENTITY CASCADE');

  const hash = await bcrypt.hash(requireEnv('SEED_PASSWORD'), 10);
  const addUser = (email: string, name: string, role: string) =>
    insert('INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4)', [email, hash, name, role]);

  await addUser('admin@example.com', 'Site Admin', 'admin');

  const skillIds = new Map<string, string>();
  for (const name of SKILLS) skillIds.set(name, await insert('INSERT INTO skills (name) VALUES ($1)', [name]));

  const openJobs: { id: string; recruiter: string }[] = [];
  let n = 0;
  for (const [c, [name, city]] of COMPANIES.entries()) {
    const slug = name.toLowerCase().replaceAll(' ', '-');
    const companyId = await insert(
      'INSERT INTO companies (name, slug, description, website, location) VALUES ($1, $2, $3, $4, $5)',
      [name, slug, `${name} builds software for growing businesses.`, `https://${slug}.example.com`, city],
    );
    const recruiters: string[] = [];
    for (const memberRole of ['owner', 'recruiter']) {
      const id = await addUser(`${memberRole}${c + 1}@example.com`, `${name} ${memberRole}`, 'recruiter');
      await client.query('INSERT INTO company_members (company_id, user_id, member_role) VALUES ($1, $2, $3)', [companyId, id, memberRole]);
      recruiters.push(id);
    }

    for (const [title, skills, salary] of ROLES) {
      for (const [level, prefix] of LEVELS.entries()) {
        // Of every 10 jobs: 8 open, 1 draft, 1 closed.
        const status = n % 10 === 8 ? 'draft' : n % 10 === 9 ? 'closed' : 'open';
        const recruiter = recruiters[n % 2]!;
        const jobId = await insert(
          `INSERT INTO jobs (company_id, created_by, title, description, location, employment_type, work_mode,
             min_experience, salary_min, salary_max, status, published_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, 'full_time', $6, $7, $8, $9, $10,
             CASE WHEN $10::job_status = 'draft' THEN NULL ELSE now() - make_interval(hours => $11) END,
             CASE WHEN $10::job_status = 'draft' THEN NULL ELSE now() + interval '45 days' END)`,
          [companyId, recruiter, `${prefix} ${title}`.trim(),
            `Join ${name} in ${city}. You will work with ${skills.join(', ')} and ship features end to end.`,
            city, MODES[n % 3], level * 2, salary + level * 400_000, salary + level * 400_000 + 300_000, status, n * 5 + 1],
        );
        for (const skill of skills) {
          await client.query('INSERT INTO job_skills (job_id, skill_id) VALUES ($1, $2)', [jobId, skillIds.get(skill)]);
        }
        if (status === 'open') openJobs.push({ id: jobId, recruiter });
        n++;
      }
    }
  }

  let applications = 0;
  for (const [i, name] of CANDIDATES.entries()) {
    const id = await addUser(`candidate${i + 1}@example.com`, name, 'candidate');
    await client.query(
      'INSERT INTO candidate_profiles (user_id, headline, location, experience_years) VALUES ($1, $2, $3, $4)',
      [id, ROLES[i % ROLES.length]![0], COMPANIES[i % COMPANIES.length]![1], i],
    );
    const pdf = demoPdf([name, ROLES[i % ROLES.length]![0], `${i} years of experience`, `Skills: ${ROLES[i % ROLES.length]![1].join(', ')}`]);
    const storageKey = `seed/candidate${i + 1}.pdf`;
    const file = path.resolve(process.env.STORAGE_DIR ?? './storage', storageKey);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, pdf);
    const resumeId = await insert(
      `INSERT INTO resumes (candidate_id, file_name, storage_key, mime_type, size_bytes, is_default)
       VALUES ($1, $2, $3, 'application/pdf', $4, true)`,
      [id, `${name} resume.pdf`, storageKey, pdf.length],
    );
    for (let k = 0; k < 5; k++) {
      const job = openJobs[(i * 7 + k * 11) % openJobs.length]!;
      const path = PATHS[(i + k) % PATHS.length]!;
      // Stages are a day apart, ending recently.
      const hoursAgo = (stage: number) => (path.length - 1 - stage) * 24 + i * 3 + k * 7 + 1;
      const applicationId = await insert(
        `INSERT INTO applications (job_id, candidate_id, resume_id, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, now() - make_interval(hours => $5), now() - make_interval(hours => $6))`,
        [job.id, id, resumeId, path.at(-1), hoursAgo(0), hoursAgo(path.length - 1)],
      );
      for (const [s, to] of path.entries()) {
        const byCandidate = to === 'applied' || to === 'withdrawn';
        await client.query(
          'INSERT INTO application_status_history (application_id, from_status, to_status, changed_by, created_at) VALUES ($1, $2, $3, $4, now() - make_interval(hours => $5))',
          [applicationId, path[s - 1] ?? null, to, byCandidate ? id : job.recruiter, hoursAgo(s)],
        );
      }
      applications++;
    }
    const saved = openJobs[(i * 3 + 1) % openJobs.length]!;
    await client.query('INSERT INTO saved_jobs (candidate_id, job_id) VALUES ($1, $2)', [id, saved.id]);
  }

  await client.query('COMMIT');
  await client.query('ANALYZE');
  console.log(`Seeded ${COMPANIES.length} companies, ${n} jobs (${openJobs.length} open), ${CANDIDATES.length} candidates, ${applications} applications.`);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
