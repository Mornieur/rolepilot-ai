import { describe, expect, it } from 'vitest';

import { targetCompanyDatabaseMessage } from './company-errors';

describe('target company database errors', () => {
  it('returns a safe duplicate provider and board identifier message', () => {
    expect(targetCompanyDatabaseMessage(true)).toBe(
      'Este provedor e identificador de painel já estão configurados.',
    );
    expect(targetCompanyDatabaseMessage(false)).toBe(
      'As empresas monitoradas estão indisponíveis no momento. Tente novamente.',
    );
  });
});
