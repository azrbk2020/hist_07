import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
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

const ExplainRequestSchema = z.object({
  topicTitle: z.string().min(1).max(300),
  codifierCode: z.string().max(40).optional(),
  question: z.string().max(1000).optional(),
  userAnswer: z.string().max(1000).optional(),
  correctAnswer: z.string().max(1000).optional(),
  mode: z.enum(['explain_topic', 'analyze_mistake', 'mnemonic', 'cause_effect']),
  customPrompt: z.string().max(1000).optional(),
});

const CompareRequestSchema = z.object({
  subjectA: z.string().min(1).max(200),
  subjectB: z.string().min(1).max(200),
  context: z.string().max(500).optional(),
});

const GenerateCardsRequestSchema = z.object({
  topicId: z.string().min(1).max(120),
  topicTitle: z.string().min(1).max(300),
  weakAreas: z.array(z.string().max(120)).max(6).optional(),
  count: z.number().int().min(1).max(5).default(3),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const aiReady = Boolean(getGeminiClient());
    res.json({ ok: true, aiAvailable: aiReady });
  });

  app.post('/api/ai/explain', async (req: Request, res: Response) => {
    const parsed = ExplainRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректные параметры запроса' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Серверный ключ Gemini API не настроен. Все основные функции курса и системы Лейтнера работают полностью автономно.',
      });
      return;
    }

    const { topicTitle, codifierCode, question, userAnswer, correctAnswer, mode, customPrompt } = parsed.data;

    const systemInstruction = `Ты — строгий академический преподаватель истории России и эксперт ЕГЭ 2027 (ФИПИ).
Правила:
1. Опирайся исключительно на достоверные исторические факты и кодификатор ФИПИ. Не выдумывай даты, цитаты или номера параграфов.
2. Если какой-то факт дискуссионный в исторической науке, явно укажи это.
3. Отвечай структурированно, понятно, на русском языке, объёмом до 250–350 слов.
4. Не изменяй официальные критерии оценивания ЕГЭ.`;

    let prompt = '';
    if (mode === 'analyze_mistake') {
      prompt = `Разбери ошибку ученика по теме "${topicTitle}"${codifierCode ? ` (код ФИПИ ${codifierCode})` : ''}.
Вопрос: ${question ?? '—'}
Ответ ученика: ${userAnswer ?? '—'}
Верный ответ: ${correctAnswer ?? '—'}
Объясни: 1) почему ответ ученика ошибочен (типичная путаница); 2) исторический контекст верного ответа; 3) приём запоминания; 4) связь с другими событиями ЕГЭ.`;
    } else if (mode === 'mnemonic') {
      prompt = `Предложи надёжные мнемонические приёмы, логические связки и хронологические якоря для запоминания дат, терминов и персоналий по теме "${topicTitle}"${question ? ` (акцент: ${question})` : ''}.`;
    } else if (mode === 'cause_effect') {
      prompt = `Раскрой ключевые причинно-следственные связи (минимум 3 цепочки «предпосылка → событие → последствие») по теме "${topicTitle}" в формате требований задания 18 ЕГЭ по истории.`;
    } else {
      prompt = `Доступно и академично объясни сложную историческую тему "${topicTitle}"${codifierCode ? ` (кодификатор ${codifierCode})` : ''}. ${customPrompt ? `Дополнительный вопрос ученика: ${customPrompt}` : ''}`;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });
      res.json({
        text: response.text ?? '',
        verificationStatus: 'needs_review',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка обращения к Gemini API';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/compare-table', async (req: Request, res: Response) => {
    const parsed = CompareRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректные параметры запроса' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Серверный ключ Gemini API не настроен. Встроенные сравнительные таблицы доступны в разделе «Курс» и «Слабые места».',
      });
      return;
    }

    const { subjectA, subjectB, context } = parsed.data;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Составь точную сравнительную таблицу для подготовки к ЕГЭ по истории России 2027: "${subjectA}" и "${subjectB}". ${context ? `Контекст: ${context}` : ''}`,
        config: {
          systemInstruction: 'Ты эксперт ЕГЭ по истории. Возвращай строго достоверные факты без вымысла. Не придумывай даты.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              rows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    criterion: { type: Type.STRING },
                    leftValue: { type: Type.STRING },
                    rightValue: { type: Type.STRING },
                  },
                },
              },
              commonSummary: { type: Type.STRING },
              differenceSummary: { type: Type.STRING },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const data = JSON.parse(raw);
      res.json({
        ...data,
        verificationStatus: 'needs_review',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка генерации сравнительной таблицы';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/generate-cards', async (req: Request, res: Response) => {
    const parsed = GenerateCardsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Некорректные параметры запроса' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Серверный ключ Gemini API не настроен.',
      });
      return;
    }

    const { topicTitle, weakAreas, count } = parsed.data;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Сгенерируй ${count} тренировочных карточек по теме "${topicTitle}" для подготовки к ЕГЭ по истории 2027.${weakAreas && weakAreas.length > 0 ? ` Слабые места ученика: ${weakAreas.join(', ')}.` : ''}`,
        config: {
          systemInstruction: 'Ты преподаватель истории России. Используй только общепризнанные исторические факты. Для каждой карточки дай вопрос, точный краткий ответ, 4 варианта (первый из вариантов может быть верным, но перемешай порядок), и подробное объяснение (контекст + мнемоника).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                explanation: { type: Type.STRING },
                cardType: { type: Type.STRING },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '[]').trim();
      const cards = JSON.parse(raw);
      res.json({
        cards,
        verificationStatus: 'needs_review',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка генерации карточек';
      res.status(502).json({ error: message });
    }
  });

  app.get('/', (_req: Request, res: Response) => {
    res.redirect('/NEW_REPO_NAME/');
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'aistudio-disable-hmr-ws',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return code
                .replaceAll('await wsTransport.connect(handlers);', 'return;')
                .replaceAll('await wsTransport.disconnect();', '/* HMR disconnect disabled */')
                .replaceAll('wsTransport.send(data);', '/* HMR send disabled */');
            }
          },
          transformIndexHtml: {
            order: 'post',
            handler(html) {
              return html.replace(/\/NEW_REPO_NAME\/NEW_REPO_NAME\//g, '/NEW_REPO_NAME/');
            },
          },
        },
      ],
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use('/NEW_REPO_NAME', express.static(distPath));
      app.get('/NEW_REPO_NAME/{*path}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
