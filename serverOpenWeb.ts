import type {
  KnowledgeFactPanel,
  SearchMode,
  SearchResult,
  TimeRange,
} from './src/types/search.ts';

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MeridianSearch/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface WikiSearchResponse {
  query?: {
    search?: Array<{
      title: string;
      pageid: number;
      snippet: string;
      timestamp?: string;
    }>;
  };
}

interface WikiSummaryResponse {
  title?: string;
  description?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

interface DuckDuckGoResponse {
  Heading?: string;
  AbstractText?: string;
  AbstractSource?: string;
  AbstractURL?: string;
  RelatedTopics?: Array<{
    Text?: string;
    FirstURL?: string;
    Topics?: Array<{ Text?: string; FirstURL?: string }>;
  }>;
}

interface HnResponse {
  hits?: Array<{
    objectID: string;
    title?: string;
    url?: string;
    author?: string;
    created_at?: string;
    points?: number;
    num_comments?: number;
    story_text?: string;
  }>;
}

interface CrossrefResponse {
  message?: {
    items?: Array<{
      DOI?: string;
      URL?: string;
      title?: string[];
      'container-title'?: string[];
      abstract?: string;
      author?: Array<{ given?: string; family?: string }>;
      published?: { 'date-parts'?: number[][] };
    }>;
  };
}

interface MdnResponse {
  documents?: Array<{
    mdn_url: string;
    title: string;
    summary: string;
  }>;
}

interface StackOverflowResponse {
  items?: Array<{
    question_id: number;
    title: string;
    link: string;
    score: number;
    answer_count: number;
    is_answered: boolean;
    creation_date?: number;
    tags?: string[];
  }>;
}

function getTimeCutoffUnix(timeRange: TimeRange): number | null {
  const nowSec = Math.floor(Date.now() / 1000);
  switch (timeRange) {
    case 'day':
      return nowSec - 86400;
    case 'week':
      return nowSec - 86400 * 7;
    case 'month':
      return nowSec - 86400 * 30;
    case 'year':
      return nowSec - 86400 * 365;
    default:
      return null;
  }
}

export async function searchOpenWebIndexes(
  query: string,
  mode: SearchMode,
  timeRange: TimeRange
): Promise<{
  overview: string;
  facts: KnowledgeFactPanel | null;
  results: SearchResult[];
  relatedQueries: string[];
}> {
  const encoded = encodeURIComponent(query);
  const cutoff = getTimeCutoffUnix(timeRange);

  const wikiPromise = fetchJsonWithTimeout<WikiSearchResponse>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&format=json&srlimit=5`
  );

  const ddgPromise = fetchJsonWithTimeout<DuckDuckGoResponse>(
    `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`
  );

  const hnUrl =
    mode === 'news' || timeRange !== 'any'
      ? `https://hn.algolia.com/api/v1/search_by_date?query=${encoded}&tags=story&hitsPerPage=6${
          cutoff ? `&numericFilters=created_at_i>${cutoff}` : ''
        }`
      : `https://hn.algolia.com/api/v1/search?query=${encoded}&tags=story&hitsPerPage=4`;
  const hnPromise = fetchJsonWithTimeout<HnResponse>(hnUrl);

  const crossrefPromise =
    mode === 'academic' || mode === 'all'
      ? fetchJsonWithTimeout<CrossrefResponse>(
          `https://api.crossref.org/works?query=${encoded}&rows=${mode === 'academic' ? 6 : 3}`
        )
      : Promise.resolve(null);

  const mdnPromise =
    mode === 'developer'
      ? fetchJsonWithTimeout<MdnResponse>(
          `https://developer.mozilla.org/api/v1/search?q=${encoded}&size=4`
        )
      : Promise.resolve(null);

  const soPromise =
    mode === 'developer'
      ? fetchJsonWithTimeout<StackOverflowResponse>(
          `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encoded}&site=stackoverflow&pagesize=4`
        )
      : Promise.resolve(null);

  const [wikiData, ddgData, hnData, crossrefData, mdnData, soData] = await Promise.all([
    wikiPromise,
    ddgPromise,
    hnPromise,
    crossrefPromise,
    mdnPromise,
    soPromise,
  ]);

  const rawResults: Array<Omit<SearchResult, 'id' | 'sourceIndex'>> = [];
  const seenUrls = new Set<string>();

  function pushUnique(item: Omit<SearchResult, 'id' | 'sourceIndex'>) {
    if (!item.url || seenUrls.has(item.url)) return;
    seenUrls.add(item.url);
    rawResults.push(item);
  }

  // Developer-first ordering when in developer mode
  if (mode === 'developer') {
    for (const doc of mdnData?.documents ?? []) {
      const url = `https://developer.mozilla.org${doc.mdn_url}`;
      pushUnique({
        title: `${doc.title} — MDN Web Docs`,
        url,
        domain: 'developer.mozilla.org',
        displayUrl: `developer.mozilla.org › ${doc.mdn_url.replace(/^\/en-US\/docs\//, '').replace(/\//g, ' › ')}`,
        snippet: stripHtml(doc.summary || 'MDN Web Docs reference documentation.'),
      });
    }

    for (const q of soData?.items ?? []) {
      pushUnique({
        title: stripHtml(q.title),
        url: q.link,
        domain: 'stackoverflow.com',
        displayUrl: `stackoverflow.com › questions › ${q.question_id}`,
        snippet: `${q.answer_count} answers · Score ${q.score}${
          q.tags?.length ? ` · Topics: ${q.tags.slice(0, 3).join(', ')}` : ''
        }`,
        publishedDate: q.creation_date
          ? new Date(q.creation_date * 1000).toISOString().slice(0, 10)
          : undefined,
      });
    }
  }

  // Academic-first ordering when in academic mode
  if (mode === 'academic') {
    for (const work of crossrefData?.message?.items ?? []) {
      const title = work.title?.[0];
      const url = work.URL || (work.DOI ? `https://doi.org/${work.DOI}` : '');
      if (!title || !url) continue;
      const year = work.published?.['date-parts']?.[0]?.[0];
      const authors = (work.author ?? [])
        .slice(0, 2)
        .map((a) => [a.given, a.family].filter(Boolean).join(' '))
        .filter(Boolean)
        .join(', ');
      const journal = work['container-title']?.[0];
      const cleanAbs = work.abstract ? stripHtml(work.abstract).slice(0, 220) : '';
      pushUnique({
        title: stripHtml(title),
        url,
        domain: 'doi.org',
        displayUrl: work.DOI ? `doi.org › ${work.DOI}` : url,
        snippet:
          cleanAbs ||
          [authors ? `Authors: ${authors}` : '', journal ? `Published in ${journal}` : '']
            .filter(Boolean)
            .join(' · ') ||
          'Peer-reviewed publication indexed via CrossRef.',
        publishedDate: year ? String(year) : undefined,
      });
    }
  }

  // News-first ordering when in news mode
  if (mode === 'news') {
    for (const hit of hnData?.hits ?? []) {
      const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      let domain = 'news.ycombinator.com';
      try {
        domain = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // keep default
      }
      pushUnique({
        title: stripHtml(hit.title || 'Discussion'),
        url,
        domain,
        displayUrl: domain,
        snippet: hit.story_text
          ? stripHtml(hit.story_text).slice(0, 220)
          : `${hit.points ?? 0} points · ${hit.num_comments ?? 0} comments · Discussed by ${
              hit.author || 'community'
            }`,
        publishedDate: hit.created_at ? hit.created_at.slice(0, 10) : undefined,
      });
    }
  }

  // DuckDuckGo Abstract if available
  if (ddgData?.AbstractText && ddgData?.AbstractURL) {
    let ddgDomain = 'duckduckgo.com';
    try {
      ddgDomain = new URL(ddgData.AbstractURL).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    pushUnique({
      title: ddgData.Heading || query,
      url: ddgData.AbstractURL,
      domain: ddgDomain,
      displayUrl: ddgDomain,
      snippet: ddgData.AbstractText,
    });
  }

  // Wikipedia articles
  for (const w of wikiData?.query?.search ?? []) {
    const slug = encodeURIComponent(w.title.replace(/\s+/g, '_'));
    pushUnique({
      title: `${w.title} — Wikipedia`,
      url: `https://en.wikipedia.org/wiki/${slug}`,
      domain: 'en.wikipedia.org',
      displayUrl: `en.wikipedia.org › wiki › ${w.title.replace(/\s+/g, '_')}`,
      snippet: `${stripHtml(w.snippet)}…`,
      publishedDate: w.timestamp ? w.timestamp.slice(0, 10) : undefined,
    });
  }

  // Fill in HN / CrossRef for 'all' mode
  if (mode === 'all') {
    for (const hit of (hnData?.hits ?? []).slice(0, 3)) {
      const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      let domain = 'news.ycombinator.com';
      try {
        domain = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }
      pushUnique({
        title: stripHtml(hit.title || 'Article'),
        url,
        domain,
        displayUrl: domain,
        snippet: hit.story_text
          ? stripHtml(hit.story_text).slice(0, 200)
          : `Community discussion (${hit.points ?? 0} points, ${hit.num_comments ?? 0} comments).`,
        publishedDate: hit.created_at ? hit.created_at.slice(0, 10) : undefined,
      });
    }

    for (const work of (crossrefData?.message?.items ?? []).slice(0, 2)) {
      const title = work.title?.[0];
      const url = work.URL || (work.DOI ? `https://doi.org/${work.DOI}` : '');
      if (!title || !url) continue;
      const year = work.published?.['date-parts']?.[0]?.[0];
      pushUnique({
        title: stripHtml(title),
        url,
        domain: 'doi.org',
        displayUrl: work.DOI ? `doi.org › ${work.DOI}` : url,
        snippet: work.abstract
          ? stripHtml(work.abstract).slice(0, 200)
          : `Academic paper${work['container-title']?.[0] ? ` in ${work['container-title'][0]}` : ''}.`,
        publishedDate: year ? String(year) : undefined,
      });
    }
  }

  const results: SearchResult[] = rawResults.slice(0, 10).map((r, i) => ({
    ...r,
    id: `openweb-${i + 1}`,
    sourceIndex: i + 1,
  }));

  // Fetch top Wikipedia page summary for crisp Facts panel & Overview if available
  const topWikiTitle = wikiData?.query?.search?.[0]?.title;
  let wikiSummary: WikiSummaryResponse | null = null;
  if (topWikiTitle) {
    wikiSummary = await fetchJsonWithTimeout<WikiSummaryResponse>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        topWikiTitle.replace(/\s+/g, '_')
      )}`,
      3000
    );
  }

  let facts: KnowledgeFactPanel | null = null;
  if (wikiSummary?.title && wikiSummary.extract) {
    facts = {
      title: wikiSummary.title,
      subtitle: wikiSummary.description || 'Encyclopedia Reference',
      summary: wikiSummary.extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(' '),
      attributes: [
        { label: 'Source', value: 'Wikipedia' },
        { label: 'Indexed results', value: String(results.length) },
      ],
    };
  }

  let overview = '';
  if (ddgData?.AbstractText) {
    overview = `${ddgData.AbstractText} [1]`;
  } else if (wikiSummary?.extract) {
    const firstSentences = wikiSummary.extract.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ');
    const wikiIdx = results.findIndex((r) => r.domain === 'en.wikipedia.org') + 1;
    overview = wikiIdx > 0 ? `${firstSentences} [${wikiIdx}]` : firstSentences;
  } else if (results.length > 0) {
    overview = `Retrieved ${results.length} live web sources for **${query}** across open web indexes [1].`;
  }

  const relatedSet = new Set<string>();
  for (const w of (wikiData?.query?.search ?? []).slice(1, 5)) {
    if (w.title.toLowerCase() !== query.toLowerCase()) {
      relatedSet.add(w.title);
    }
  }
  for (const t of ddgData?.RelatedTopics ?? []) {
    if (t.Text && relatedSet.size < 5) {
      const shortTopic = t.Text.split(' - ')[0].trim();
      if (shortTopic.length > 3 && shortTopic.length < 60) {
        relatedSet.add(shortTopic);
      }
    }
  }

  return {
    overview,
    facts,
    results,
    relatedQueries: Array.from(relatedSet).slice(0, 5),
  };
}
