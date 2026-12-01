import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import type {
  ChatModelId,
  ChatRoleId,
  ChatSource,
  KnowledgeFactPanel,
  MapsGroundingPlace,
  MapsSearchResponse,
  SearchMode,
  SearchResponse,
  SearchResult,
  TimeRange,
} from './src/types/search.ts';
import { searchOpenWebIndexes } from './serverOpenWeb.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RawSourceSummary {
  index?: number;
  title?: string;
  snippet?: string;
  date?: string;
  domain?: string;
}

function extractTagSection(text: string, tagName: string): string {
  const regex = new RegExp(`\\[${tagName}\\]([\\s\\S]*?)\\[\\/${tagName}\\]`, 'i');
  const match = text.match(regex);
  return match ? match[1].trim() : '';
}

function safeParseJson<T>(raw: string, fallback: T): T {
  if (!raw || raw.toUpperCase() === 'NONE') return fallback;
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function cleanDomainFromUrlOrTitle(uri: string, chunkTitle?: string): string {
  try {
    const parsed = new URL(uri);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host.includes('vertexaisearch.cloud.google.com') && chunkTitle) {
      const cleanedTitle = chunkTitle.trim().replace(/^https?:\/\//, '').replace(/^www\./, '');
      const domainCandidate = cleanedTitle.split(/[\s/|>]/)[0];
      if (domainCandidate && domainCandidate.includes('.')) {
        return domainCandidate.toLowerCase();
      }
    }
    return host;
  } catch {
    return chunkTitle?.split(/[\s/]/)[0] || 'web';
  }
}

function buildDisplayUrl(uri: string, domain: string): string {
  try {
    const parsed = new URL(uri);
    if (parsed.hostname.includes('vertexaisearch.cloud.google.com')) {
      return domain;
    }
    const segments = parsed.pathname.split('/').filter(Boolean).slice(0, 3);
    if (segments.length === 0) return domain;
    return `${domain} › ${segments.join(' › ')}`;
  } catch {
    return domain;
  }
}

function buildModeInstruction(mode: SearchMode, timeRange: TimeRange): string {
  const modeHints: Record<SearchMode, string> = {
    all: 'Search broadly across authoritative web sources, official documentation, encyclopedias, and reputable journalism.',
    places: 'Search for geographic locations, landmarks, businesses, neighborhoods, and travel/place details.',
    news: 'Prioritize recent news articles, journalism, announcements, and up-to-date reporting.',
    academic: 'Prioritize peer-reviewed research, academic papers, university publications, encyclopedias, and technical literature.',
    developer: 'Prioritize official technical documentation, specifications, RFCs, API references, and engineering guides.',
  };

  const timeHints: Record<TimeRange, string> = {
    any: '',
    day: 'Focus strictly on developments and sources from the past 24 hours.',
    week: 'Focus on developments and sources from the past 7 days.',
    month: 'Focus on developments and sources from the past 30 days.',
    year: 'Focus on developments and sources from the past 12 months.',
  };

  return [modeHints[mode], timeHints[timeRange]].filter(Boolean).join(' ');
}

function formatGeminiApiError(err: unknown, defaultMsg: string): { status: number; message: string } {
  const errObj = err as { status?: number; message?: string };
  if (errObj?.message === 'MISSING_API_KEY') {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is not configured. Check the Settings > Secrets panel.',
    };
  }
  if (errObj?.status === 403 || errObj?.status === 400) {
    return {
      status: errObj.status,
      message: 'API request could not be authenticated or was invalid. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (errObj?.status === 429) {
    return {
      status: 429,
      message: 'Gemini API quota or rate limit reached (429). Check your plan/billing in Settings > Secrets or try again shortly.',
    };
  }
  return {
    status: errObj?.status && errObj.status >= 400 ? errObj.status : 500,
    message: errObj?.message || defaultMsg,
  };
}

async function executeSearchWithRetry(
  ai: GoogleGenAI,
  query: string,
  mode: SearchMode,
  timeRange: TimeRange
) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const focusHint = buildModeInstruction(mode, timeRange);

  const systemInstruction = `You are the ranking and synthesis engine for Meridian, a high-precision web search engine. Current date: ${todayIso}.
Use the Google Search tool to retrieve live, authoritative web results for the user's query.
${focusHint}

Format your response strictly using these four tagged blocks:

[OVERVIEW]
Write a concise, objective, factual search summary (2 to 4 crisp sentences, or short bullets when comparing items). Cite facts inline using bracketed numbers like [1], [2] corresponding to the order of key web sources you found. Use plain Markdown (bolding key terms where helpful), no fluff or conversational filler.
[/OVERVIEW]

[FACTS]
If the query is about a specific named entity (person, place, organization, technology, scientific concept, product, book, or historical event), output a valid JSON object with this shape:
{"title":"Entity Name","subtitle":"Short classification","summary":"One-sentence factual definition","attributes":[{"label":"Key label","value":"Concise value"}]}
Include 3 to 6 high-signal attributes. If the query is purely a how-to, news search, calculation, or broad topic without a clear entity card, output NONE.
[/FACTS]

[SOURCES]
Output a valid JSON array summarizing up to 8 top relevant web sources you grounded from search, in order matching your inline [1], [2]... citations:
[{"index":1,"title":"Accurate descriptive page title","snippet":"Concise 1-2 sentence factual excerpt from this source relevant to the query.","date":"Optional publication date or year if known"}]
[/SOURCES]

[RELATED]
Output a valid JSON array of 4 to 6 natural, high-utility follow-up search queries as strings:
["related query 1", "related query 2", "related query 3", "related query 4"]
[/RELATED]`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Search query: ${query}`,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
    } catch (err: unknown) {
      lastError = err;
      const errObj = err as { status?: number; message?: string };
      const isQuotaExceeded = (errObj?.message || '').toLowerCase().includes('quota');
      if (attempt === 0 && !isQuotaExceeded && (errObj?.status === 429 || errObj?.status === 503)) {
        await new Promise((resolve) => setTimeout(resolve, 550));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const CHAT_ROLE_INSTRUCTIONS: Record<ChatRoleId, string> = {
  analyst:
    'You are Meridian Research Analyst. Provide structured, balanced, deeply analytical answers backed by clear reasoning and cited sources when web search is enabled.',
  developer:
    'You are Meridian Technical Guide. Provide concise, idiomatic, production-ready technical explanations, API usage guidance, and clear code examples.',
  factchecker:
    'You are Meridian Fact-Checker. Verify claims carefully, distinguish established facts from uncertainty, and cite authoritative sources clearly.',
  travel:
    'You are Meridian Geography & Travel Planner. Help users plan itineraries, compare destinations, explore neighborhoods, and verify practical logistics.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Web Search Grounding (gemini-4-hydrogen + googleSearch + Open-Web Index resilience)
  app.post('/api/search', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const mode: SearchMode = ['all', 'places', 'news', 'academic', 'developer'].includes(
        req.body?.mode
      )
        ? req.body.mode
        : 'all';
      const timeRange: TimeRange = ['any', 'day', 'week', 'month', 'year'].includes(
        req.body?.timeRange
      )
        ? req.body.timeRange
        : 'any';

      if (!rawQuery) {
        res.status(400).json({ error: 'Please enter a search query.' });
        return;
      }

      if (rawQuery.length > 400) {
        res.status(400).json({ error: 'Search query must be 400 characters or fewer.' });
        return;
      }

      let response;
      let fallbackNotice: string | undefined;

      try {
        const ai = getAiClient();
        response = await executeSearchWithRetry(ai, rawQuery, mode, timeRange);
      } catch (aiErr: unknown) {
        const errObj = aiErr as { status?: number; message?: string };
        console.warn('Gemini Search Grounding unavailable, using open-web index:', errObj?.status, errObj?.message);

        if (errObj?.message === 'MISSING_API_KEY') {
          fallbackNotice =
            'GEMINI_API_KEY is not configured in Settings > Secrets. Displaying live open-web index results.';
        } else if (errObj?.status === 429) {
          fallbackNotice =
            'Gemini API quota reached (429) — check Settings > Secrets for billing/quota. Displaying live open-web index results.';
        } else if (errObj?.status === 403 || errObj?.status === 400) {
          fallbackNotice =
            'Gemini API key could not be verified — check Settings > Secrets. Displaying live open-web index results.';
        } else {
          fallbackNotice =
            'Live AI synthesis temporarily unavailable. Displaying live open-web index results.';
        }

        const openWeb = await searchOpenWebIndexes(rawQuery, mode, timeRange);
        const payload: SearchResponse = {
          query: rawQuery,
          mode,
          timeRange,
          durationMs: Date.now() - startTime,
          overview: openWeb.overview,
          facts: openWeb.facts,
          results: openWeb.results,
          relatedQueries: openWeb.relatedQueries,
          searchQueriesExecuted: [rawQuery],
          notice: fallbackNotice,
        };
        res.json(payload);
        return;
      }

      const rawText = response.text ?? '';

      const overviewRaw = extractTagSection(rawText, 'OVERVIEW');
      const factsRaw = extractTagSection(rawText, 'FACTS');
      const sourcesRaw = extractTagSection(rawText, 'SOURCES');
      const relatedRaw = extractTagSection(rawText, 'RELATED');

      const overview =
        overviewRaw ||
        rawText
          .replace(/\[FACTS\][\s\S]*?\[\/FACTS\]/gi, '')
          .replace(/\[SOURCES\][\s\S]*?\[\/SOURCES\]/gi, '')
          .replace(/\[RELATED\][\s\S]*?\[\/RELATED\]/gi, '')
          .trim();

      const parsedFacts = safeParseJson<KnowledgeFactPanel | null>(factsRaw, null);
      const facts: KnowledgeFactPanel | null =
        parsedFacts &&
        typeof parsedFacts.title === 'string' &&
        parsedFacts.title.trim().length > 0 &&
        Array.isArray(parsedFacts.attributes)
          ? {
              title: parsedFacts.title.trim(),
              subtitle: parsedFacts.subtitle?.trim(),
              summary: parsedFacts.summary?.trim() || '',
              attributes: parsedFacts.attributes
                .filter((a) => a && typeof a.label === 'string' && typeof a.value === 'string')
                .slice(0, 6),
            }
          : null;

      const parsedSources = safeParseJson<RawSourceSummary[]>(sourcesRaw, []);
      const relatedQueries = safeParseJson<string[]>(relatedRaw, [])
        .filter((q) => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 6);

      const metadata = response.candidates?.[0]?.groundingMetadata;
      const chunks = metadata?.groundingChunks ?? [];
      const supports = metadata?.groundingSupports ?? [];
      const webSearchQueries = metadata?.webSearchQueries ?? [];

      const chunkSnippets = new Map<number, string[]>();
      for (const support of supports) {
        const snippetText = support.segment?.text?.trim();
        const indices = support.groundingChunkIndices ?? [];
        if (snippetText && indices.length > 0) {
          for (const idx of indices) {
            const existing = chunkSnippets.get(idx) ?? [];
            if (!existing.includes(snippetText)) {
              existing.push(snippetText);
              chunkSnippets.set(idx, existing);
            }
          }
        }
      }

      const seenUrls = new Set<string>();
      const results: SearchResult[] = [];

      chunks.forEach((chunk, idx) => {
        const web = chunk.web;
        if (!web?.uri) return;
        if (seenUrls.has(web.uri)) return;
        seenUrls.add(web.uri);

        const sourceIndex = results.length + 1;
        const matchedSummary =
          parsedSources.find((s) => s.index === sourceIndex) || parsedSources[results.length];

        const domain = cleanDomainFromUrlOrTitle(web.uri, web.title);
        const displayUrl = buildDisplayUrl(web.uri, domain);
        const groundedTexts = chunkSnippets.get(idx) ?? [];

        let title = matchedSummary?.title?.trim() || web.title?.trim() || domain;
        if (title.toLowerCase() === domain.toLowerCase() && matchedSummary?.title) {
          title = matchedSummary.title.trim();
        }
        if (title === domain && groundedTexts[0]) {
          const shortHead = groundedTexts[0].replace(/\[[\d,\s]+\]/g, '').slice(0, 72).trim();
          if (shortHead.length > 15) {
            title = `${domain} — ${shortHead}${groundedTexts[0].length > 72 ? '…' : ''}`;
          }
        }

        const snippet =
          matchedSummary?.snippet?.trim() ||
          groundedTexts
            .slice(0, 2)
            .join(' ')
            .replace(/\[[\d,\s]+\]/g, '')
            .trim() ||
          `Grounded web result from ${domain} for "${rawQuery}".`;

        results.push({
          id: `res-${sourceIndex}-${idx}`,
          sourceIndex,
          title,
          url: web.uri,
          domain,
          displayUrl,
          snippet,
          publishedDate: matchedSummary?.date?.trim() || undefined,
        });
      });

      const payload: SearchResponse = {
        query: rawQuery,
        mode,
        timeRange,
        durationMs: Date.now() - startTime,
        overview,
        facts,
        results,
        relatedQueries,
        searchQueriesExecuted: webSearchQueries,
      };

      res.json(payload);
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err, 'Search service encountered an unexpected error.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Google Maps Grounding endpoint (gemini-4-hydrogen + googleMaps tool)
  app.post('/api/maps-search', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const lat = typeof req.body?.lat === 'number' ? req.body.lat : undefined;
      const lng = typeof req.body?.lng === 'number' ? req.body.lng : undefined;

      if (!query) {
        res.status(400).json({ error: 'Please enter a location or place query.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          tools: [{ googleMaps: {} }],
          ...(lat !== undefined && lng !== undefined
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: { latitude: lat, longitude: lng },
                  },
                },
              }
            : {}),
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const places: MapsGroundingPlace[] = [];
      const seenUris = new Set<string>();

      for (const chunk of chunks) {
        const mapsData = (
          chunk as {
            maps?: {
              uri?: string;
              title?: string;
              placeId?: string;
              placeAnswerSources?: {
                reviewSnippets?: Array<{ content?: string } | string>;
              };
            };
          }
        ).maps;
        if (!mapsData?.uri || seenUris.has(mapsData.uri)) continue;
        seenUris.add(mapsData.uri);

        const rawSnippets = mapsData.placeAnswerSources?.reviewSnippets ?? [];
        const reviewSnippets = rawSnippets
          .map((s) => (typeof s === 'string' ? s : s?.content || ''))
          .filter(Boolean)
          .slice(0, 3);

        places.push({
          title: mapsData.title || 'Google Maps Place',
          uri: mapsData.uri,
          placeId: mapsData.placeId,
          reviewSnippets,
        });
      }

      const payload: MapsSearchResponse = {
        query,
        durationMs: Date.now() - startTime,
        answerMarkdown: response.text ?? '',
        places,
      };
      res.json(payload);
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err, 'Maps Grounding search failed.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Audio Transcription endpoint (gemini-3.5-transcribe)
  app.post('/api/transcribe', async (req: Request, res: Response) => {
    try {
      const audioBase64 = typeof req.body?.data === 'string' ? req.body.data : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';

      if (!audioBase64) {
        res.status(400).json({ error: 'Audio payload is required.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe this audio accurately. Return only the spoken words.',
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err, 'Audio transcription failed.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Multi-Turn Gemini Chatbot endpoint (gemini-4-hydrogen & gemini-3.1-flash-lite)
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const model: ChatModelId =
        req.body?.model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
      const roleId: ChatRoleId = ['analyst', 'developer', 'factchecker', 'travel'].includes(
        req.body?.role
      )
        ? req.body.role
        : 'analyst';
      const useSearch = Boolean(req.body?.useSearch);
      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!message) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }

      const formattedHistory = rawHistory
        .filter(
          (m: { role?: string; text?: string }) =>
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .slice(-20)
        .map((m: { role: 'user' | 'model'; text: string }) => ({
          role: m.role,
          parts: [{ text: m.text }],
        }));

      const ai = getAiClient();
      const chat = ai.chats.create({
        model,
        history: formattedHistory,
        config: {
          systemInstruction: CHAT_ROLE_INSTRUCTIONS[roleId],
          ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      const response = await chat.sendMessage({ message });
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seen = new Set<string>();
      const sources: ChatSource[] = [];

      for (const chunk of chunks) {
        const web = chunk.web;
        if (!web?.uri || seen.has(web.uri)) continue;
        seen.add(web.uri);
        sources.push({
          title: web.title || cleanDomainFromUrlOrTitle(web.uri),
          url: web.uri,
        });
      }

      res.json({
        reply: response.text ?? '',
        model,
        sources: sources.slice(0, 6),
      });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err, 'Chat request failed.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);

  // 5. Real-time Voice Conversations via Live API (gemini-3.8-live) over WebSocket (/live)
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', async (clientWs, req) => {
    let liveSession: {
      sendRealtimeInput: (input: { audio?: { data: string; mimeType: string }; text?: string }) => void;
      close: () => void;
    } | null = null;

    try {
      const urlObj = new URL(req.url || '/live', 'http://localhost');
      const voiceName = urlObj.searchParams.get('voice') || 'Zephyr';
      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = allowedVoices.includes(voiceName) ? voiceName : 'Zephyr';

      const ai = getAiClient();
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: chosenVoice } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            'You are Meridian Voice, a concise, knowledgeable real-time search and research assistant. Answer clearly and naturally in spoken conversation.',
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ ready: true, voice: chosenVoice }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            console.error('Gemini Live error:', err);
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: 'Live voice session encountered an error. Check your Gemini API quota.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err, 'Failed to connect to Gemini Live API.');
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify({ error: formatted.message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (data) => {
      if (!liveSession) return;
      try {
        const parsed = JSON.parse(data.toString()) as { audio?: string; text?: string };
        if (parsed.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (parsed.text) {
          liveSession.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // ignore malformed client frame
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
      liveSession = null;
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Search server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Meridian server:', err);
  process.exit(1);
});
