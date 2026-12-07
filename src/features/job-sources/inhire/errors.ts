import { JobSourceError, type JobSourceErrorCode } from '@/features/job-sources/errors';

const messages: Record<JobSourceErrorCode, string> = {
  'invalid-board': 'O identificador InHire é inválido. Use o subdomínio de <tenant>.inhire.app.',
  'not-found': 'A InHire não encontrou esse identificador. Revise o subdomínio da empresa.',
  timeout: 'A InHire não respondeu a tempo. Tente novamente.',
  unavailable: 'A InHire está indisponível no momento. Tente novamente.',
  'invalid-response': 'A InHire retornou uma resposta inesperada. Tente novamente mais tarde.',
};

export class InhireError extends JobSourceError {
  constructor(code: JobSourceErrorCode) {
    super(code, messages[code]);
  }
}
