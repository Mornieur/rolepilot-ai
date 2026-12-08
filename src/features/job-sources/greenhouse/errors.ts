import { JobSourceError, type JobSourceErrorCode } from '@/features/job-sources/errors';

export type GreenhouseErrorCode = JobSourceErrorCode;

const messages: Record<GreenhouseErrorCode, string> = {
  'invalid-board':
    'O identificador do quadro Greenhouse configurado é inválido. Revise o token nas configurações da empresa.',
  'not-found':
    'O identificador do quadro Greenhouse configurado não foi encontrado. Revise o token nas configurações da empresa.',
  timeout: 'A Greenhouse não respondeu a tempo. Tente solicitar a prévia novamente.',
  unavailable: 'A Greenhouse está temporariamente indisponível. Tente novamente.',
  'invalid-response': 'A Greenhouse retornou uma resposta inesperada. Tente novamente mais tarde.',
};

export class GreenhouseError extends JobSourceError {
  constructor(code: GreenhouseErrorCode) {
    super(code, messages[code]);
  }
}
