import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function requiredUrl(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to generate SEO files`);
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/') {
    throw new Error(`${name} must be an HTTP(S) origin without a path`);
  }
  return url.origin;
}

function requiredApiBaseUrl() {
  const value = process.env.VITE_API_URL;
  if (!value) throw new Error('VITE_API_URL must be set to generate SEO files');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.search || url.hash) {
    throw new Error('VITE_API_URL must be an HTTP(S) URL without query or hash');
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

function escapeXml(value) {
  return value.replace(/[<>&"']/g, (character) => {
    const entities = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return entities[character] || character;
  });
}

async function main() {
  const siteUrl = requiredUrl('SITE_URL');
  const apiBaseUrl = requiredApiBaseUrl();
  const response = await fetch(`${apiBaseUrl}/books`);
  if (!response.ok)
    throw new Error(
      `Could not load published books for sitemap: API returned ${response.status}`,
    );
  const books = await response.json();
  if (!Array.isArray(books))
    throw new Error('The public books API returned an invalid response');

  const publishedBooks = books.filter(
    (book) =>
      book &&
      typeof book.id === 'string' &&
      book.status === 'APPROVED',
  );
  const entries = [
    { loc: `${siteUrl}/`, lastmod: null },
    { loc: `${siteUrl}/browse`, lastmod: null },
    { loc: `${siteUrl}/authors`, lastmod: null },
    { loc: `${siteUrl}/contact`, lastmod: null },
    { loc: `${siteUrl}/privacy`, lastmod: null },
    { loc: `${siteUrl}/tos`, lastmod: null },
    ...publishedBooks.map((book) => ({
      loc: `${siteUrl}/books/${encodeURIComponent(book.id)}`,
      lastmod:
        typeof book.updatedAt === 'string' &&
        Number.isFinite(Date.parse(book.updatedAt))
          ? new Date(book.updatedAt).toISOString()
          : null,
    })),
  ];
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.flatMap(({ loc, lastmod }) => [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      '  </url>',
    ]),
    '</urlset>',
    '',
  ].join('\n');

  const frontendDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
  );
  const distDir = path.join(frontendDir, 'dist');
  const robotsTemplate = await readFile(
    path.join(frontendDir, 'public', 'robots.txt'),
    'utf8',
  );
  await mkdir(distDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(distDir, 'sitemap.xml'), sitemap),
    writeFile(
      path.join(distDir, 'robots.txt'),
      `${robotsTemplate.trimEnd()}\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
    ),
  ]);
  console.log(
    `Generated sitemap with ${publishedBooks.length} public book pages at ${siteUrl}/sitemap.xml`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
