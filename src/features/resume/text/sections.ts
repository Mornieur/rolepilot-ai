/** Usual section titles in Portuguese, English and Spanish, compared without accents or case. */
const titles = [
  'resumo( profissional)?',
  'perfil( profissional)?',
  'sobre( mim)?',
  'objetivos?( profissional| profissionais)?',
  'experiencias?( profissional| profissionais| de trabalho)?',
  'historico profissional',
  'formacao( academica| educacional)?',
  'educacao',
  'escolaridade',
  'habilidades?( tecnicas)?',
  'competencias?( tecnicas)?',
  'conhecimentos( tecnicos)?',
  'tecnologias',
  'idiomas?',
  'certificac(ao|oes)',
  'certificados',
  'cursos( e certificacoes| complementares)?',
  'projetos( pessoais)?',
  'publicacoes',
  'premios',
  'voluntariado',
  'contatos?',
  'informacoes adicionais',
  '(professional |career )?summary',
  'profile',
  'about( me)?',
  'objective',
  '(work |professional )?experience',
  'employment history',
  'education',
  '(technical )?skills',
  'languages?',
  'certifications?',
  'certificates?',
  'projects',
  'publications',
  'awards',
  'volunteering',
  'contact',
  'experiencia laboral',
  'formacion( academica)?',
];
const pattern = new RegExp(`^(?:${titles.join('|')})$`);

export function isSectionTitle(line: string) {
  return pattern.test(
    line
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/\s*:$/, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}
