export interface AiApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function getApiCandidates(endpointPath: string): string[] {
  const cleanPath = endpointPath.replace(/^\/+/, '');
  const configuredApiBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

  const candidates: string[] = [];
  if (configuredApiBase) {
    candidates.push(`${configuredApiBase}/${cleanPath}`);
  }
  candidates.push(`/${cleanPath}`);
  if (baseUrl && baseUrl !== '') {
    candidates.push(`${baseUrl}/${cleanPath}`);
  }
  return candidates;
}

/**
 * Safely calls the backend AI endpoints with external backend / subpath fallback
 * and safe non-JSON error handling so proxy/HTTP errors aren't masked.
 */
export async function postAiJson<T>(
  endpointPath: string,
  payload: unknown,
  timeoutMs = 45000,
): Promise<AiApiResult<T>> {
  const candidates = getApiCandidates(endpointPath);

  let lastError = 'Нет связи с сервером ИИ. Разбор доступен по встроенным объяснениям ниже.';

  for (let i = 0; i < candidates.length; i += 1) {
    const url = candidates[i];
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      window.clearTimeout(timer);

      const rawText = await res.text();
      let parsed: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
      }

      if (res.ok && parsed) {
        return { ok: true, data: parsed as T };
      }

      // If 404/405 on root /api and we have a subpath candidate, try the next URL
      if ((res.status === 404 || res.status === 405) && i + 1 < candidates.length) {
        continue;
      }

      if (parsed && typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
        return { ok: false, error: parsed.error };
      }

      if (res.status === 404) {
        lastError =
          'Сервер ИИ недоступен на статическом хостинге. Используйте встроенный исторический разбор ниже.';
      } else if (res.status === 504 || res.status === 408) {
        lastError =
          'ИИ-преподаватель отвечал слишком долго. Попробуйте нажать кнопку ещё раз.';
      } else {
        lastError = `Сервер ИИ временно недоступен (код ${res.status}). Попробуйте повторить запрос.`;
      }
      return { ok: false, error: lastError };
    } catch (err) {
      window.clearTimeout(timer);
      if (err instanceof DOMException && err.name === 'AbortError') {
        lastError = 'Превышено время ожидания ответа ИИ. Попробуйте повторить запрос.';
        return { ok: false, error: lastError };
      }
      if (i + 1 < candidates.length) {
        continue;
      }
    }
  }

  return { ok: false, error: lastError };
}
