// NewsML-G2 (IPTC 2.35) projection of the news stream.
import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'
import SITE from '../../data/site-meta'

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blog'))
    .sort((a, b) => +new Date(b.data.date) - +new Date(a.data.date))
    .slice(0, 100)

  const items = posts.map((post) => {
    const slug = post.id.replace(/\.mdx?$/, '')
    const isoDate = new Date(post.data.date).toISOString()
    const urn = `urn:oimlsmart:news:${slug}`
    return `    <newsItem xml:lang="en" standard="NewsML-G2" standardversion="2.35" conformance="power" guid="${escapeXml(urn)}" version="1">
      <itemMeta>
        <itemClass qcode="ninat:text"/>
        <provider qcode="nprov:oimlsmart">
          <name>${escapeXml(SITE.title)}</name>
        </provider>
        <versionCreated>${isoDate}</versionCreated>
      </itemMeta>
      <contentMeta>
        <contentCreated>${isoDate}</contentCreated>
        <headline>${escapeXml(post.data.title)}</headline>
        ${post.data.summary ? `<description>${escapeXml(post.data.summary)}</description>` : '<description/>'}
        <by>${escapeXml(post.data.author)}</by>
      </contentMeta>
    </newsItem>`
  })

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<newsMessage xmlns="http://iptc.org/std/nar/2006-10-01/">
  <header>
    <sent>${new Date().toISOString()}</sent>
    <sender>${escapeXml(SITE.title)}</sender>
  </header>
  <itemSet>
${items.join('\n')}
  </itemSet>
</newsMessage>
`

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
