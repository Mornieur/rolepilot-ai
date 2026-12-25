import {
  matchingDefaults,
  type CandidateProfile,
  type PersistedJob,
  type Seniority,
  type WorkModel,
} from '@/types/domain';
import type { DeterministicJobEvaluation, EvaluationReason } from '@/features/job-evaluation/types';

export function normalizeText(value: string | null | undefined) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}#+]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Spelling variants of the same term, on normalized text. Both the job text and the profile terms
 * go through it, so "Front-end", "Frontend" and "front end" match each other. Generic technology
 * spellings only: a profile's own terms come from what the person fills in.
 */
const aliases: [RegExp, string][] = [
  [/\bfront end\b/g, 'frontend'],
  [/\bback end\b/g, 'backend'],
  [/\bfull stack\b/g, 'fullstack'],
  [/\breact ?js\b/g, 'react'],
  [/\bnext ?js\b/g, 'nextjs'],
  [/\bnode ?js\b/g, 'nodejs'],
  [/\bvue ?js\b/g, 'vue'],
  [/\btype ?script\b/g, 'typescript'],
  [/\bjava ?script\b/g, 'javascript'],
];

/** Normalized text with the spelling variants above folded into one form. */
export function canonicalText(value: string | null | undefined) {
  return aliases.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    normalizeText(value),
  );
}

// "Desenvolvedor(a)", "Pessoa Desenvolvedora", "Desenvolvimento", "Dev", "Programador(a)".
const developer = String.raw`(?:desenvolvedora?(?: (?:o|a|or|ora))*|desenvolvimento|dev|programadora?(?: a)?)`;
const engineer = String.raw`(?:engenheir[oa](?: [oa])*|engenharia)`;
// "Gerente de Engenharia de Software" manages the area; it is not an engineering title.
const notManaged = String.raw`(?<!\b(?:gerente|gestora?|coordenadora?|diretora?)(?: a)?(?: (?:de|em))? )`;
const level = String.raw`(?: (?:junior|jr|pleno|pl|senior|sr|especialista|web))*`;

/**
 * Portuguese job titles folded into the English role the rules below know. Generic roles become
 * "software engineer" or "web engineer", so they still need frontend evidence in the posting.
 */
const portugueseRoles: [RegExp, string][] = [
  [
    new RegExp(`${notManaged}\\b${developer}(${level}) react\\b(?! native)`, 'g'),
    'react developer$1',
  ],
  [
    new RegExp(`${notManaged}\\b(?:${engineer}|${developer}) (?:de|em) software\\b`, 'g'),
    'software engineer',
  ],
  [new RegExp(`${notManaged}\\b${developer} web\\b`, 'g'), 'web engineer'],
  [
    new RegExp(
      `${notManaged}\\b(?:${engineer}|${developer})(?: (?:de|em))? (?:ia|ai|inteligencia artificial)\\b|\\bia engineer\\b`,
      'g',
    ),
    'ai engineer',
  ],
];

/**
 * A job title or a desired role. Never the description: "desenvolvimento web" in its text would
 * become "web engineer" and count as frontend evidence.
 */
function roleText(value: string) {
  return portugueseRoles.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    canonicalText(value),
  );
}

const unique = (values: string[]) => [...new Set(values.map(canonicalText).filter(Boolean))];

function includesTerm(text: string, term: string) {
  const normalized = canonicalText(term);
  return normalized
    ? new RegExp(`(^|\\s)${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`).test(text)
    : false;
}

function terms(text: string, values: string[]) {
  return unique(values).filter((term) => includesTerm(text, term));
}

const frontendSignals = ['frontend', 'front end', 'react', 'ui engineer', 'web engineer'];
const adjacentEngineeringTitles = [
  'software engineer',
  'full stack',
  'fullstack',
  'web engineer',
  'design system engineer',
];
const directFrontendTitles = ['frontend', 'front end', 'ui engineer', 'react developer'];
const clearlyDistantTitles = [
  'backend',
  'data engineer',
  'cyber',
  'security',
  'android',
  'ios',
  'mobile',
  'designer',
  'product manager',
  'sales',
  'human resources',
  'recruit',
];

/** Exclusions that describe the role: "Full Stack" in a frontend posting's text is not the role. */
const roleExclusions = ['fullstack', 'backend', 'mobile', 'devops'];
/** Server technologies that, alone in an engineering title, make it a backend role. */
const serverTitle =
  /(?:^|\s)(?:java|spring|kotlin|net|c#|golang|go|php|ruby|rails|python|django|node|nodejs|sql|pl sql|scala|rust)(?=\s|$)/;
const frontendTitle = /\b(?:frontend|react|ui engineer|web engineer|design system)\b/;

/** The posting says backend is the job itself, not just a team to work with. */
const backendFocus =
  /\b(?:foco|base|experiencia|desenvolvimento|focus|focused|experience)(?: \w+){0,3} backend\b/;

function excludesRole(role: string, title: string, description: string) {
  if (includesTerm(title, role)) return true;
  if (frontendTitle.test(title)) return false;
  if (role === 'backend') return serverTitle.test(title) || backendFocus.test(description);
  // A generic title says nothing about the role, so there the posting's own text decides.
  return (
    role === 'fullstack' &&
    (includesTerm(title, 'software engineer') || includesTerm(title, 'ai engineer')) &&
    includesTerm(description, role)
  );
}

/** Text of an HTML description, keeping the letter of accents sent as entities (`ingl&ecirc;s`). */
function plainText(html: string | null) {
  return (html ?? '')
    .replace(/&([a-z])(?:acute|grave|circ|tilde|cedil|uml);/gi, '$1')
    .replace(/<[^>]+>|&[a-z#0-9]+;/gi, ' ');
}

const englishTerms = ['ingles', 'english'];
const englishRequirement = new RegExp(
  [
    String.raw`\bingles (?:\w+ ){0,2}?(?:intermediario|avancado|fluente|fluencia)\b`,
    String.raw`\b(?:fluente|fluencia|proficiencia|conversacao|dominio) (?:\w+ ){0,3}?ingles\b`,
    String.raw`\bingles no dia a dia\b`,
    String.raw`\b(?:fluent|fluency|advanced|proficient|proficiency|excellent|strong) (?:\w+ ){0,4}?english\b`,
    String.raw`\benglish (?:\w+ ){0,2}?(?:proficiency|fluency|skills|communication|is required|is a must|is mandatory)\b`,
    String.raw`\b(?:communicat\w*|present|interviews) (?:\w+ ){0,7}?in (?:both )?english\b`,
  ].join('|'),
  'g',
);
const optionalBefore =
  /\b(?:diferencia(?:l|is)|desejave(?:l|is)|nice to have|bonus points?|a plus)\b[^]{0,80}$/;
const optionalAfter = /^[^]{0,40}\b(?:diferencial|desejavel|nice to have|a plus)\b/;
const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** The posting asks for conversational English, or is itself written in English. */
function requiresEnglish(description: string) {
  const text = normalizeText(description);
  const english = count(text, /\b(?:the|and|you|with|our|will)\b/g);
  const portuguese = count(text, /\b(?:de|que|com|para|voce|nao|uma)\b/g);
  if (english >= 5 && english > portuguese) return true;
  return [...text.matchAll(englishRequirement)].some(
    (match) =>
      !optionalBefore.test(text.slice(0, match.index)) &&
      !optionalAfter.test(text.slice(match.index + match[0].length)),
  );
}

function matchExclusions(
  exclusions: string[],
  title: string,
  searchable: string,
  description: string | null,
) {
  return unique(exclusions).filter((term) => {
    if (englishTerms.includes(term)) return requiresEnglish(plainText(description));
    if (roleExclusions.includes(term))
      return excludesRole(term, title, canonicalText(plainText(description)));
    return includesTerm(searchable, term);
  });
}

function hasFrontendRequirementsEvidence(searchable: string) {
  return frontendSignals.some((term) => includesTerm(searchable, term));
}

function matchDesiredRole(title: string, frontendEvidence: string, roles: string[]) {
  const desiredRoles = roles.map(roleText);
  const literal = terms(title, desiredRoles);
  const profileTargetsFrontend = unique(desiredRoles).some((role) =>
    frontendSignals.some((signal) => role.includes(signal)),
  );
  // Without a frontend target there is no evidence to ask for: the literal match decides.
  if (!profileTargetsFrontend) return literal;
  const specificLiteral = literal.filter((term) => !adjacentEngineeringTitles.includes(term));
  if (specificLiteral.length) return specificLiteral;
  const titleIsDistant = clearlyDistantTitles.some((term) => includesTerm(title, term));
  const titleIsAdjacent = adjacentEngineeringTitles.some((term) => includesTerm(title, term));
  const hasFrontendEvidence = hasFrontendRequirementsEvidence(frontendEvidence);
  return !titleIsDistant &&
    (directFrontendTitles.some((term) => includesTerm(title, term)) ||
      (titleIsAdjacent && hasFrontendEvidence))
    ? ['adjacent frontend role']
    : [];
}

const seniorityPatterns: [Seniority, RegExp][] = [
  ['junior', /\b(intern|internship|trainee|estagio|estagiari[oa]|junior|jr)\b/],
  // "Pl" is short for Pleno; PL/SQL is a language.
  ['mid', /\b(mid level|mid|pleno|pl(?! sql))\b/],
  ['senior', /\b(senior|sr)\b/],
  ['staff', /\b(staff|principal)\b/],
  // "Lead" as a role, not "Lead Generation" / "Lead Gen".
  ['lead', /\b(lead(?! gen)|leader|lider)\b/],
  ['manager', /\b(manager|gerente|coordenador|coordinator)\b/],
  ['head', /\b(head|director|diretor|vp|vice president)\b/],
];

function detectSeniorities(title: string) {
  return seniorityPatterns.filter(([, pattern]) => pattern.test(title)).map(([level]) => level);
}

function detectModels(text: string, location: string | null, offices: string[]): WorkModel[] {
  const result: WorkModel[] = [];
  const locationText = normalizeText([location, ...offices].filter(Boolean).join(' '));

  if (
    /\b(remote|remoto)\s+(role|position|work|trabalho|opportunity|job|vaga)\b|\b(fully|100)\s+(remote|remoto)\b|\b(work|working)\s+(remote|remotely)\b/.test(
      text,
    ) ||
    /\b(remote|remoto)\b/.test(locationText)
  )
    result.push('remote');
  if (/\b(hybrid|hibrido)\b/.test(text) || /\b(hybrid|hibrido)\b/.test(locationText))
    result.push('hybrid');
  if (
    /\b(on site|onsite|presencial)\b/.test(text) ||
    /\b(on site|onsite|presencial)\b/.test(locationText)
  )
    result.push('on-site');

  return result;
}

const brazilNamed = /\b(brazil|brasil|br|latam|latin america|america latina|south america)\b/;
const anyCountry = /\b(americas|anywhere|worldwide|global)\b/;
// Countries and regions that exclude Brazil. Other Latin American countries are left out on
// purpose: a "Remote - Mexico" job may hire across LATAM, so it gets a warning, not a discard.
const otherCountry =
  /\b(us|usa|united states|estados unidos|north america|canada|uk|united kingdom|europe|emea|germany|france|spain|portugal|netherlands|poland|ireland|india|apac|australia|japan|singapore)\b/;

const brazilianCity =
  /\b(sao paulo|rio de janeiro|belo horizonte|curitiba|porto alegre|florianopolis|campinas|barueri|osasco|recife|salvador|fortaleza|brasilia)\b/;
// Only for work at a place: unlike a remote job, an office there is not reachable from Brazil.
const otherOffice =
  /\b(mexico|cdmx|argentina|buenos aires|colombia|bogota|medellin|chile|santiago|peru|lima|uruguay|montevideo|costa rica|new york|manhattan|san francisco|seattle|miami|florida|california|vancouver|toronto|london|lisbon|lisboa|barcelona|madrid|italy|milan|austria|vienna|romania|bucharest|switzerland|sweden|denmark|israel|tel aviv|dubai|united arab emirates|hong kong|china|taiwan|korea)\b/;

/** True when every place the location names is an office or a country outside Brazil. */
function worksAbroad(job: PersistedJob, models: WorkModel[]) {
  // The location comes first: some boards list every office of the company in `offices`.
  const place = normalizeText(job.location ?? job.offices.join(' '));
  if (brazilNamed.test(place) || brazilianCity.test(place)) return false;
  const remote =
    /\b(remote|remoto)\b/.test(place) || (models.length === 1 && models[0] === 'remote');
  return otherCountry.test(place) || (!remote && otherOffice.test(place));
}

/**
 * For a remote job: true when it can be done from Brazil, false when the location names only
 * another country or region, null when nothing says either way. The location decides first:
 * "Remote - US (anywhere in the US)" is restricted to the US, and a description that merely
 * mentions Brazil does not override a location in another country.
 */
function remoteFromBrazil(job: PersistedJob): boolean | null {
  const place = normalizeText([job.location, ...job.offices].filter(Boolean).join(' '));
  if (brazilNamed.test(place)) return true;
  if (otherCountry.test(place)) return false;
  if (anyCountry.test(place)) return true;
  if (brazilNamed.test(normalizeText(job.descriptionText))) return true;
  return null;
}

/** Order used to give each discarded job exactly one main reason. */
export const rejectionOrder = [
  'excluded',
  'title',
  'required',
  'work-model',
  'remote-scope',
  'seniority',
] as const;

/** The first failing gate in `rejectionOrder`: counts each discarded job once. */
export function primaryRejectionReason(evaluation: DeterministicJobEvaluation) {
  if (evaluation.eligible) return null;
  const failed = new Set(
    evaluation.reasons.filter((reason) => reason.outcome === 'fail').map((reason) => reason.code),
  );
  return rejectionOrder.find((code) => failed.has(code)) ?? 'unknown';
}

export const rejectionReasonLabels: Record<(typeof rejectionOrder)[number] | 'unknown', string> = {
  excluded: 'Competência excluída',
  title: 'Cargo incompatível',
  required: 'Competências obrigatórias insuficientes',
  'work-model': 'Modelo de trabalho incompatível',
  'remote-scope': 'Vaga restrita a outro país',
  seniority: 'Senioridade fora das aceitas',
  unknown: 'Não identificado',
};

/** Discarded jobs by main reason: each job counted once, so the counts add up to the discards. */
export function countPrimaryRejections(evaluations: DeterministicJobEvaluation[]) {
  const counts = new Map<string, number>();
  for (const evaluation of evaluations) {
    const reason = primaryRejectionReason(evaluation);
    if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts]
    .map(([code, count]) => ({
      code,
      label: rejectionReasonLabels[code as keyof typeof rejectionReasonLabels] ?? code,
      count,
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

export function evaluateJob(
  profile: CandidateProfile,
  job: PersistedJob,
): DeterministicJobEvaluation {
  const title = roleText(job.title);
  const searchable = canonicalText(
    [job.title, job.descriptionText, job.location, ...job.departments, ...job.offices]
      .filter(Boolean)
      .join(' '),
  );
  const frontendEvidence = canonicalText(
    [job.descriptionText, job.location, ...job.departments, ...job.offices]
      .filter(Boolean)
      .join(' '),
  );
  const reasons: EvaluationReason[] = [];
  let score = 0;

  const required = terms(searchable, profile.requiredSkills);
  const preferred = terms(searchable, profile.preferredSkills);
  const excluded = matchExclusions(profile.excludedSkills, title, searchable, job.descriptionText);
  const titleTerms = matchDesiredRole(title, frontendEvidence, profile.desiredRoles);
  const detectedSeniorities = detectSeniorities(title);
  const detectedModels = detectModels(searchable, job.location, job.offices);
  const locationTerms = job.location
    ? terms(canonicalText([job.location, ...job.offices].join(' ')), profile.locations)
    : [];

  const requiredTotal = unique(profile.requiredSkills).length;
  const requiredCoverage = requiredTotal ? required.length / requiredTotal : 1;
  const settings = { ...matchingDefaults, ...definedOnly(profile) };
  const requiredOk = requiredCoverage >= settings.requiredCoveragePercent / 100;
  const titleOk = profile.desiredRoles.length === 0 || titleTerms.length > 0;
  const excludedOk = excluded.length === 0;
  const seniorityOk =
    detectedSeniorities.length === 0
      ? null
      : detectedSeniorities.some((level) => profile.acceptedSeniorities.includes(level));
  const locationOk =
    !job.location || profile.locations.length === 0 ? null : locationTerms.length > 0;
  const workModelOk =
    detectedModels.length === 0 || profile.acceptedWorkModels.length === 0
      ? null
      : detectedModels.some((model) => profile.acceptedWorkModels.includes(model));
  // "Remoto elegível para o Brasil": only matters when the job is remote and the profile asks for it.
  const remoteScopeOk =
    settings.remoteScope === 'brazil' && detectedModels.includes('remote')
      ? remoteFromBrazil(job)
      : null;
  // A remote job restricted to another country is still fine if another model it offers is accepted.
  const otherAcceptedModel = detectedModels.some(
    (model) => model !== 'remote' && profile.acceptedWorkModels.includes(model),
  );
  const abroad = settings.remoteScope === 'brazil' && worksAbroad(job, detectedModels);
  const remoteScopeBlocks = abroad || (remoteScopeOk === false && !otherAcceptedModel);
  const seniorityBlocks = settings.seniorityBlocking && seniorityOk === false;

  if (titleOk) {
    score += profile.desiredRoles.length ? 25 : 0;
    reasons.push({
      code: 'title',
      outcome: 'pass',
      message: 'Cargo-alvo ou papel adjacente compatível.',
    });
  } else reasons.push({ code: 'title', outcome: 'fail', message: 'Cargo distante do perfil.' });
  if (requiredOk) {
    score += profile.requiredSkills.length ? 35 : 0;
    reasons.push({
      code: 'required',
      outcome: 'pass',
      message: `Cobertura de skills obrigatórias: ${required.length}/${requiredTotal}.`,
    });
  } else
    reasons.push({
      code: 'required',
      outcome: 'fail',
      message: `Cobertura mínima de skills obrigatórias não atingida (${required.length}/${requiredTotal}; mínimo ${settings.requiredCoveragePercent}%).`,
    });
  if (preferred.length) {
    score += Math.min(15, preferred.length * 5);
    reasons.push({ code: 'preferred', outcome: 'pass', message: 'Skills desejáveis encontradas.' });
  }
  if (requiredOk && requiredCoverage < 1)
    reasons.push({
      code: 'required-partial',
      outcome: 'neutral',
      message: 'Uma skill obrigatória não foi encontrada; verifique manualmente.',
    });
  if (!excludedOk) {
    score -= 40;
    reasons.push({
      code: 'excluded',
      outcome: 'fail',
      message: 'Uma palavra-chave excluída foi encontrada.',
    });
  }
  if (remoteScopeBlocks)
    reasons.push({
      code: 'remote-scope',
      outcome: 'fail',
      message: 'Vaga restrita a outro país; o perfil só aceita vagas elegíveis para o Brasil.',
    });
  else if (settings.remoteScope === 'brazil' && detectedModels.includes('remote'))
    reasons.push({
      code: 'remote-scope',
      outcome: remoteScopeOk ? 'pass' : 'neutral',
      message: remoteScopeOk
        ? 'Remoto elegível para o Brasil.'
        : remoteScopeOk === false
          ? 'Remoto restrito a outro país, mas a vaga também oferece outro modelo aceito.'
          : 'Remoto sem país informado; confira se aceita o Brasil.',
    });
  for (const [code, value, label] of [
    ['seniority', seniorityOk, 'Senioridade'],
    ['location', locationOk, 'Localização'],
    ['work-model', workModelOk, 'Modelo de trabalho'],
  ] as const) {
    if (value === true) {
      score += 10;
      reasons.push({ code, outcome: 'pass', message: `${label} compatível.` });
    } else if (value === false) {
      score -= 10;
      reasons.push({
        code,
        outcome:
          code === 'work-model' || (code === 'seniority' && seniorityBlocks) ? 'fail' : 'neutral',
        message:
          code === 'work-model'
            ? 'Modelo de trabalho incompatível com o perfil.'
            : code === 'seniority' && seniorityBlocks
              ? 'Senioridade fora das aceitas pelo perfil.'
              : `${label} diferente; revise manualmente.`,
      });
    } else
      reasons.push({
        code,
        outcome: 'neutral',
        message: `${label} desconhecido ou sem restrição.`,
      });
  }

  const eligible =
    requiredOk &&
    titleOk &&
    excludedOk &&
    workModelOk !== false &&
    !remoteScopeBlocks &&
    !seniorityBlocks;
  return {
    job,
    profileId: profile.id,
    eligible,
    status: eligible ? 'eligible' : 'rejected',
    evaluatedAt: new Date().toISOString(),
    score: Math.max(0, Math.min(100, score)),
    reasons,
    matchedKeywords: [...new Set([...required, ...preferred])],
    matchedRequiredKeywords: required,
    matchedPreferredKeywords: preferred,
    excludedKeywordMatches: excluded,
    titleMatch: {
      matched: profile.desiredRoles.length ? titleTerms.length > 0 : null,
      matchedTerms: titleTerms,
    },
    seniorityMatch: { matched: seniorityOk, detectedSeniorities },
    locationMatch: { matched: locationOk, matchedTerms: locationTerms },
    workModelMatch: { matched: workModelOk, detectedModels },
  };
}

function definedOnly(profile: CandidateProfile) {
  return Object.fromEntries(
    (['seniorityBlocking', 'remoteScope', 'requiredCoveragePercent'] as const)
      .filter((key) => profile[key] !== undefined)
      .map((key) => [key, profile[key]]),
  ) as Partial<typeof matchingDefaults>;
}

export function sortEvaluations(results: DeterministicJobEvaluation[]) {
  return [...results].sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      b.score - a.score ||
      b.job.lastSeenAt.localeCompare(a.job.lastSeenAt) ||
      a.job.title.localeCompare(b.job.title) ||
      a.job.id.localeCompare(b.job.id),
  );
}
