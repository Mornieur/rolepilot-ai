import type { Job, JobAnalysis } from '@/types/domain';

export const mockProfileIds = {
  frontend: '11111111-1111-4111-8111-111111111111',
  data: '22222222-2222-4222-8222-222222222222',
} as const;

export const jobs: Job[] = [
  {
    id: 'atlas-frontend',
    externalId: 'AT-204',
    source: 'Atlas Careers',
    title: 'Senior Frontend Engineer',
    company: 'Atlas',
    location: 'Remoto — Américas',
    workModel: 'remote',
    seniority: 'senior',
    description: 'Desenvolver ferramentas de fluxo de trabalho acessíveis com React e TypeScript.',
    originalUrl: null,
    publishedAt: '2026-07-28T09:00:00Z',
    collectedAt: '2026-07-29T08:00:00Z',
  },
  {
    id: 'northstar-product',
    externalId: 'NS-87',
    source: 'Northstar Jobs',
    title: 'Product Engineer',
    company: 'Northstar',
    location: 'São Paulo, Brasil',
    workModel: 'hybrid',
    seniority: 'senior',
    description: 'Atuar da descoberta de produto à entrega de aplicações web.',
    originalUrl: null,
    publishedAt: '2026-07-27T13:00:00Z',
    collectedAt: '2026-07-29T08:00:00Z',
  },
  {
    id: 'harbor-data',
    externalId: 'HB-411',
    source: 'Harbor Talent',
    title: 'Senior Data Analyst',
    company: 'Harbor',
    location: 'Remoto — Brasil',
    workModel: 'remote',
    seniority: 'senior',
    description: 'Influenciar decisões de produto com SQL, Python e relatórios de BI.',
    originalUrl: null,
    publishedAt: '2026-07-26T15:00:00Z',
    collectedAt: '2026-07-29T08:00:00Z',
  },
  {
    id: 'pixel-junior',
    externalId: 'PX-19',
    source: 'Pixel Board',
    title: 'Junior React Developer',
    company: 'Pixel',
    location: 'Rio de Janeiro, Brasil',
    workModel: 'hybrid',
    seniority: 'junior',
    description: 'Apoiar um time React que constrói experiências de marketing.',
    originalUrl: null,
    publishedAt: '2026-07-25T11:00:00Z',
    collectedAt: '2026-07-29T08:00:00Z',
  },
  {
    id: 'legacy-php',
    externalId: 'LG-67',
    source: 'Legacy Works',
    title: 'PHP Platform Engineer',
    company: 'Legacy Works',
    location: 'São Paulo, Brasil',
    workModel: 'on-site',
    seniority: 'senior',
    description: 'Manter e evoluir uma plataforma PHP de forma presencial.',
    originalUrl: null,
    publishedAt: '2026-07-24T10:00:00Z',
    collectedAt: '2026-07-29T08:00:00Z',
  },
];

const frontendAnalyses: JobAnalysis[] = [
  {
    profileId: mockProfileIds.frontend,
    jobId: 'atlas-frontend',
    score: 94,
    recommendation: 'recommended',
    confidence: 96,
    strengths: [
      'Forte compatibilidade com React e TypeScript',
      'Remoto nas Américas',
      'Foco em acessibilidade',
    ],
    gaps: ['Nenhuma lacuna relevante'],
    blockingReasons: [],
    summary:
      'Uma correspondência de exemplo excepcionalmente próxima para este perfil de frontend.',
  },
  {
    profileId: mockProfileIds.frontend,
    jobId: 'northstar-product',
    score: 76,
    recommendation: 'consider',
    confidence: 82,
    strengths: ['Trabalho de produto em nível sênior', 'Função próxima de React'],
    gaps: ['Escopo de produto mais amplo que o de uma função especialista em frontend'],
    blockingReasons: [],
    summary: 'Uma boa oportunidade adjacente neste conjunto de exemplo.',
  },
  {
    profileId: mockProfileIds.frontend,
    jobId: 'harbor-data',
    score: 22,
    recommendation: 'skipped',
    confidence: 93,
    strengths: ['Nível sênior'],
    gaps: ['Função de analista de dados'],
    blockingReasons: ['A função está fora do caminho de frontend desejado'],
    summary: 'O modelo de trabalho serve, mas a função não.',
  },
  {
    profileId: mockProfileIds.frontend,
    jobId: 'pixel-junior',
    score: 31,
    recommendation: 'skipped',
    confidence: 98,
    strengths: ['Experiência relevante em React'],
    gaps: ['Nível júnior'],
    blockingReasons: ['A senioridade está abaixo da faixa aceita'],
    summary: 'Stack relevante, mas abaixo da senioridade desejada por este perfil.',
  },
  {
    profileId: mockProfileIds.frontend,
    jobId: 'legacy-php',
    score: 8,
    recommendation: 'skipped',
    confidence: 98,
    strengths: ['Nível sênior'],
    gaps: ['PHP está excluído', 'Modelo de trabalho presencial'],
    blockingReasons: ['Habilidade excluída'],
    summary: 'Não atende às restrições principais deste perfil.',
  },
];

const dataAnalyses: JobAnalysis[] = [
  {
    profileId: mockProfileIds.data,
    jobId: 'atlas-frontend',
    score: 18,
    recommendation: 'skipped',
    confidence: 95,
    strengths: ['Modelo de trabalho remoto'],
    gaps: ['Foco em React e TypeScript'],
    blockingReasons: ['A função está fora do caminho de dados desejado'],
    summary: 'Uma boa função de engenharia, mas não para este perfil de dados.',
  },
  {
    profileId: mockProfileIds.data,
    jobId: 'northstar-product',
    score: 41,
    recommendation: 'consider',
    confidence: 76,
    strengths: ['Híbrido no Brasil', 'Contexto de produto'],
    gaps: ['Sem ênfase em SQL ou Python'],
    blockingReasons: [],
    summary: 'A exposição a produto pode ser útil, mas a compatibilidade de habilidades é parcial.',
  },
  {
    profileId: mockProfileIds.data,
    jobId: 'harbor-data',
    score: 96,
    recommendation: 'recommended',
    confidence: 97,
    strengths: ['Forte compatibilidade com SQL e Python', 'Foco em análise de produto'],
    gaps: ['Nenhuma lacuna relevante'],
    blockingReasons: [],
    summary: 'Uma correspondência de exemplo excepcionalmente próxima para este perfil de dados.',
  },
  {
    profileId: mockProfileIds.data,
    jobId: 'pixel-junior',
    score: 12,
    recommendation: 'skipped',
    confidence: 96,
    strengths: ['Híbrido no Brasil'],
    gaps: ['Função de frontend', 'Nível júnior'],
    blockingReasons: ['A função está fora do caminho de dados desejado'],
    summary: 'Não está alinhada à função ou ao nível desejado por este perfil.',
  },
  {
    profileId: mockProfileIds.data,
    jobId: 'legacy-php',
    score: 9,
    recommendation: 'skipped',
    confidence: 97,
    strengths: ['Nível sênior'],
    gaps: ['Foco em plataforma PHP', 'Modelo de trabalho presencial'],
    blockingReasons: ['A função está fora do caminho de dados desejado'],
    summary: 'Não atende aos requisitos de função ou modelo de trabalho deste perfil.',
  },
];

export const jobAnalyses = [...frontendAnalyses, ...dataAnalyses];

export function getMockAnalysis(profileId: string, jobId: string, analyses: JobAnalysis[]) {
  const exact = analyses.find(
    (analysis) => analysis.profileId === profileId && analysis.jobId === jobId,
  );
  if (exact) return exact;
  const fallback = analyses.find((analysis) => analysis.jobId === jobId);
  return fallback
    ? { ...fallback, profileId, summary: `Análise de exemplo provisória: ${fallback.summary}` }
    : undefined;
}
