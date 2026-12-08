import { Document, Font, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';

import { parseResumeBlocks, toWinAnsi } from './blocks';

// Never split words with hyphens: résumé readers (people and ATS) should see whole words.
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 56,
    paddingHorizontal: 52,
    fontFamily: 'Helvetica',
    fontSize: 10.5,
    // No lineHeight here: on the Page it suppresses the `render` footer (react-pdf 4.9).
    color: '#111827',
  },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 16, marginBottom: 14 },
  heading: { fontFamily: 'Helvetica-Bold', fontSize: 12, marginTop: 12, marginBottom: 4 },
  paragraph: { marginBottom: 6, lineHeight: 1.45 },
  bullet: { flexDirection: 'row', marginBottom: 3, paddingLeft: 4 },
  bulletMark: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#111827',
    marginTop: 6,
    marginRight: 7,
  },
  bulletText: { flex: 1, lineHeight: 1.45 },
  footer: { position: 'absolute', bottom: 24, left: 52, fontSize: 8.5, color: '#6b7280' },
});

export function ResumeDocument({ title, content }: { title: string; content: string }) {
  const blocks = parseResumeBlocks(toWinAnsi(content));
  return (
    <Document title={toWinAnsi(title)} creator="RolePilot" producer="RolePilot" language="pt-BR">
      <Page size="A4" style={styles.page} wrap>
        <Text style={styles.title}>{toWinAnsi(title)}</Text>
        {blocks.map((block, index) =>
          block.kind === 'heading' ? (
            <Text key={index} style={styles.heading} minPresenceAhead={24}>
              {block.text}
            </Text>
          ) : block.kind === 'bullet' ? (
            <View key={index} style={styles.bullet} wrap={false}>
              <View style={styles.bulletMark} />
              <Text style={styles.bulletText}>{block.text}</Text>
            </View>
          ) : (
            <Text key={index} style={styles.paragraph}>
              {block.text}
            </Text>
          ),
        )}
        <Text
          style={styles.footer}
          fixed
          render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
        />
      </Page>
    </Document>
  );
}

/** Loaded with `import()` only when the person asks for the PDF. */
export function renderResumePdf(input: { title: string; content: string }): Promise<Blob> {
  return pdf(<ResumeDocument {...input} />).toBlob();
}
