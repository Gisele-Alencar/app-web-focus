export interface SheetsSubmissionPayload {
  participantName: string;
  email: string;
  team: string;
  project: string;
  githubUrl: string;
  description: string;
  images?: Array<{
    name: string;
    type: string;
    data: string;
  }>;
}

export interface SheetsSubmissionResponse {
  ok: boolean;
  id?: string;
  error?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GITHUB_PATTERN = /^https:\/\/github\.com\/[^/\s]+\/[^/\s#?]+\/?$/i;
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const MAX_IMAGES = 3;

export function validateSheetsSubmission(payload: SheetsSubmissionPayload): string | null {
  const images = payload.images ?? [];
  if (!payload.participantName.trim()) return 'Informe o nome do participante.';
  if (!EMAIL_PATTERN.test(payload.email.trim())) return 'Informe um e-mail válido.';
  if (!payload.team.trim()) return 'Equipe não identificada.';
  if (!payload.project.trim()) return 'Projeto não identificado.';
  if (!GITHUB_PATTERN.test(payload.githubUrl.trim())) return 'Informe uma URL válida de repositório público no GitHub.';
  if (!payload.description.trim()) return 'Informe a descrição ou o README do projeto.';
  if (images.length > MAX_IMAGES) return 'Envie no máximo três imagens.';
  if (images.some((image) => image.data.length > Math.ceil(MAX_IMAGE_SIZE / 3) * 4)) {
    return 'Cada imagem deve ter no máximo 2 MB.';
  }
  return null;
}

export async function submitToGoogleSheets(payload: SheetsSubmissionPayload): Promise<SheetsSubmissionResponse> {
  console.info('[sheets] Submission handler called.');
  const submission = { ...payload, images: payload.images ?? [] };
  const validationError = validateSheetsSubmission(submission);
  if (validationError) {
    console.warn('[sheets] Submission rejected by client-side validation.');
    return { ok: false, error: validationError };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 100_000);

  try {
    console.info('[sheets] Sending submission to the same-origin API.', {
      imageCount: submission.images.length,
    });
    const response = await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
      signal: controller.signal,
    });

    console.info('[sheets] API response received.', { status: response.status });
    if (!response.ok) {
      const errorResult = await response.json().catch(() => null) as SheetsSubmissionResponse | null;
      return {
        ok: false,
        error: errorResult?.error || `O serviço recusou o envio (HTTP ${response.status}).`,
      };
    }

    const result = await response.json() as SheetsSubmissionResponse;
    if (!result.ok || !result.id) {
      return { ok: false, error: result.error || 'Não foi possível registrar a submissão.' };
    }
    return result;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      console.error('[sheets] Submission request timed out.');
      return { ok: false, error: 'O envio excedeu o tempo limite. Tente novamente.' };
    }
    console.error('[sheets] Submission request failed.', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : 'Unknown network error',
    });
    return {
      ok: false,
      error: error instanceof Error
        ? 'Não foi possível conectar ao serviço de submissão. Verifique sua conexão e tente novamente.'
        : 'Falha ao enviar a submissão.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
