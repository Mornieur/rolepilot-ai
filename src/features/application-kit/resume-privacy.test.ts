import { describe, expect, it } from 'vitest';

import { CONTACT_WITHHELD, resumeRedactor } from './resume-privacy';
import { parseResumeStructure } from './resume-structure';

const redact = resumeRedactor(parseResumeStructure('Maria Souza\n\n# Experiência\n- Next.js'));

describe('personal data kept out of the request', () => {
  it.each([
    'CPF: 123.456.789-09',
    'RG 12.345.678-9',
    'Endereço: Rua das Flores, 10, São Paulo',
    'Data de nascimento: 01/02/1990',
    'Estado civil: solteira',
    'Nascida em 01/02/1990',
  ])('withholds the line "%s"', (line) => {
    expect(redact(line)).toBe(CONTACT_WITHHELD);
  });

  it.each([
    ['Moro na Rua das Flores, 10', '10'],
    ['Documento 123.456.789-09 em anexo', '123.456'],
    ['CEP 01310-100', '01310'],
    ['Telefone +351 912 345 678', '912'],
  ])('withholds the data inside "%s"', (line, hidden) => {
    expect(redact(line)).not.toContain(hidden);
  });

  it.each([
    '07/2024 – atual',
    'Reduziu em 40% o tempo de 1.200.000 acessos por mês.',
    'Endereçou incidentes em produção com React 19 e Next.js 16.',
    'Identidades visuais e Design Systems',
    'Residência em Software na UFPE',
    'Identidade visual e Design System em React',
    'Address accessibility issues in React apps',
    'Escalou a plataforma para +1.000.000 de usuários',
    'App de entregas de rua com foco em desempenho, 3 países',
    'Contato com mais de 100 clientes, 2021-2024',
  ])('keeps the fact "%s"', (line) => {
    expect(redact(line)).toBe(line);
  });
});
