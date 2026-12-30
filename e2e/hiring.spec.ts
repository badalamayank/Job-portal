import { expect, test, type Page } from '@playwright/test';

const run = Date.now();
const job = `Platform Engineer ${run}`;

async function signUp(page: Page, role: 'I am hiring' | 'I am looking for a job', name: string, email: string) {
  await page.goto('/register');
  await page.getByLabel(role).check();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct-horse');
  await page.getByRole('button', { name: 'Create account' }).click();
}

test('a recruiter posts a job, a candidate applies, and the recruiter shortlists them', async ({ browser }) => {
  const recruiter = await (await browser.newContext()).newPage();
  const candidate = await (await browser.newContext()).newPage();
  recruiter.on('dialog', (d) => d.accept());

  await signUp(recruiter, 'I am hiring', 'Rina Recruiter', `rina${run}@example.com`);
  await recruiter.getByLabel('Company name').fill(`Lotus Works ${run}`);
  await expect(recruiter.getByLabel('Web address')).toHaveValue(`lotus-works-${run}`);
  await recruiter.getByRole('button', { name: 'Add company' }).click();
  await recruiter.getByRole('link', { name: 'Post a job' }).click();
  await recruiter.getByLabel('Job title').fill(job);
  await recruiter.getByLabel('Description').fill('Too short');
  await recruiter.getByRole('button', { name: 'Publish job' }).click();
  await expect(recruiter.getByText('Describe the job in at least 20 characters.')).toBeVisible();
  await recruiter.getByLabel('Description').fill('Run the platform that every product team builds on.');
  await recruiter.getByLabel('Skills').fill('Docker, PostgreSQL');
  await recruiter.getByRole('button', { name: 'Publish job' }).click();
  await expect(recruiter.getByText('No applicants yet')).toBeVisible();

  await signUp(candidate, 'I am looking for a job', 'Asha Verma', `asha${run}@example.com`);
  await candidate.getByLabel('Job title or skill').fill(job);
  await candidate.getByRole('button', { name: 'Search jobs' }).click();
  await expect(candidate.getByRole('heading', { name: job, level: 2 })).toBeVisible();
  await candidate.getByRole('button', { name: 'Apply', exact: true }).click();
  await candidate.getByLabel('Resume file').setInputFiles({ name: 'asha.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
  await candidate.getByLabel('Cover letter').fill('I like platforms.');
  await candidate.getByRole('button', { name: 'Send application' }).click();
  await candidate.getByRole('link', { name: 'View application' }).click();
  await expect(candidate.getByRole('list', { name: 'Status: Applied' })).toBeVisible();

  await recruiter.reload(); // Also proves the login survives a page reload.
  await recruiter.getByRole('link', { name: 'Asha Verma' }).click();
  const download = recruiter.waitForEvent('download');
  await recruiter.getByRole('button', { name: 'Download asha.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('asha.pdf');
  await recruiter.getByLabel('Note for your team').fill('Private note');
  await recruiter.getByRole('button', { name: 'Shortlist' }).click();
  await expect(recruiter.getByRole('list', { name: 'Status: Shortlisted' })).toBeVisible();

  await candidate.reload();
  await expect(candidate.getByRole('list', { name: 'Status: Shortlisted' })).toBeVisible();
  await expect(candidate.getByText('Private note')).toBeHidden();
});

test('a visitor is sent back to the job after logging in, and cannot open recruiter pages', async ({ page }) => {
  await page.goto('/recruiter');
  await expect(page).toHaveURL(/\/login\?next=%2Frecruiter/);
  await signUp(page, 'I am looking for a job', 'Kabir Shah', `kabir${run}@example.com`);
  await expect(page.getByRole('heading', { name: 'Where do you want to work next?' })).toBeVisible();
  await page.goto('/recruiter');
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
});
