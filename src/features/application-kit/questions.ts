export const KIT_MAX_QUESTIONS = 10;
export const KIT_MAX_QUESTION_CHARS = 300;
export const KIT_MAX_QUESTIONS_INPUT = 4_000;

/** Used when the person does not paste the form's own questions. */
export const DEFAULT_KIT_QUESTIONS = [
  'Conte sobre a sua experiência mais relevante para esta vaga.',
  'Qual é a sua pretensão salarial?',
  'Qual é a sua disponibilidade para começar?',
  'Você tem autorização para trabalhar no local da vaga?',
];

export type KitQuestion = { id: string; text: string; personal: boolean };

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Personal facts the résumé cannot settle: pay, availability, work authorization, relocation,
 * documents and protected or private data. Prefer false positives: the person answers these.
 */
const PERSONAL_PATTERNS = [
  /salari|salary|remunera|pretens|compensation|faixa de pagamento|beneficio|benefits/,
  /disponibilidade|availability|quando (voce )?pode (comecar|iniciar)|data de inicio|start date|notice period|aviso previo/,
  /autoriza\w* (para|de|a) trabalh|work authori[sz]ation|authori[sz]ed to work|permissao de trabalho|\bvisto\b|\bvisa\b|sponsorship|patrocinio|cidadania|citizenship|nacionalidade|passaporte/,
  /mudanca|realoca|relocat|morar em|onde (voce )?mora|endereco|\baddress\b|cidade (onde|que) mora/,
  /\bcpf\b|\brg\b|documento de identidade|telefone|\bphone\b|whatsapp|e-?mail pessoal|data de nascimento|\bidade\b|\bage\b|how old/,
  /genero|gender|pronome|\braca\b|etnia|\brace\b|ethnicity|deficiencia|disability|\bpcd\b|orientacao sexual|religi|estado civil|\bfilhos\b/,
  /\breferencias?\b|reference contact|linkedin|github|portfolio url/,
];

export function isPersonalQuestion(text: string) {
  const folded = fold(text);
  return PERSONAL_PATTERNS.some((pattern) => pattern.test(folded));
}

/** One question per line; numbering and bullets are dropped, duplicates removed. */
export function parseKitQuestions(raw: string | null | undefined): KitQuestion[] {
  const seen = new Set<string>();
  const texts = (raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^(\d+[.)]|[-•*])\s+/, '')
        .trim(),
    )
    .filter((line) => {
      const key = fold(line);
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, KIT_MAX_QUESTIONS)
    .map((line) => line.slice(0, KIT_MAX_QUESTION_CHARS));
  return (texts.length ? texts : DEFAULT_KIT_QUESTIONS).map((text, index) => ({
    id: `Q${index + 1}`,
    text,
    personal: isPersonalQuestion(text),
  }));
}
