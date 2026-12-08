export function targetCompanyDatabaseMessage(isDuplicate: boolean) {
  return isDuplicate
    ? 'Este provedor e identificador de painel já estão configurados.'
    : 'As empresas monitoradas estão indisponíveis no momento. Tente novamente.';
}
