import type { JobSourceProvider, TargetCompany } from '@/types/domain';

export type SuggestedCompany = {
  name: string;
  provider: Extract<JobSourceProvider, 'greenhouse' | 'inhire'>;
  boardIdentifier: string;
  /** What the public board showed on the verification date; openings change. */
  evidence: string;
};

export const SUGGESTIONS_VERIFIED_AT = '2026-12-23';

/**
 * Companies whose public boards had front-end, full-stack or web openings open to Brazil when
 * they were read (one read each). Evidence and rejected boards: docs/INTEGRATIONS.md.
 */
export const suggestedCompanies: SuggestedCompany[] = [
  {
    name: 'Brex',
    provider: 'greenhouse',
    boardIdentifier: 'brex',
    evidence: 'Senior Software Engineer, Frontend · São Paulo',
  },
  {
    name: 'Wellhub (Gympass)',
    provider: 'greenhouse',
    boardIdentifier: 'gympass',
    evidence: 'Senior Frontend Software Engineer · Brasil, remoto',
  },
  {
    name: 'Canonical',
    provider: 'greenhouse',
    boardIdentifier: 'canonical',
    evidence: 'Web Engineer · remoto, qualquer país',
  },
  {
    name: 'Stone',
    provider: 'greenhouse',
    boardIdentifier: 'stone',
    evidence: 'Software Engineer Pleno C# com React · remoto',
  },
  {
    name: 'Jusbrasil',
    provider: 'greenhouse',
    boardIdentifier: 'jusbrasil',
    evidence: 'Senior Software Engineer, Fullstack · remoto (país não informado)',
  },
  {
    name: 'Olist',
    provider: 'inhire',
    boardIdentifier: 'olist',
    evidence: 'Desenvolvedor Full Stack Pleno · Brasil, remoto',
  },
  {
    name: 'VTEX',
    provider: 'greenhouse',
    boardIdentifier: 'vtex',
    evidence: 'Engenharia de software no Brasil; sem vaga só de front-end nesta leitura',
  },
  {
    name: 'QuintoAndar',
    provider: 'greenhouse',
    boardIdentifier: 'quintoandar',
    evidence: 'Engenharia de software no Brasil; sem vaga só de front-end nesta leitura',
  },
];

export function pendingSuggestions(
  companies: Pick<TargetCompany, 'provider' | 'boardIdentifier'>[],
) {
  const configured = new Set(companies.map((c) => `${c.provider}:${c.boardIdentifier}`));
  return suggestedCompanies.filter((s) => !configured.has(`${s.provider}:${s.boardIdentifier}`));
}
