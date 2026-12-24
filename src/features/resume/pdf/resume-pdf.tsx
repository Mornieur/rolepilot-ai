import { Document, Font, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';

import { parseResumeBlocks, toWinAnsi } from './blocks';

// Never split words with hyphens: résumé readers (people and ATS) should see whole words.
Font.registerHyphenationCallback((word) => [word]);

// react-pdf computes lineHeight from the style's own fontSize (18 when absent), not the inherited one.
const body = { fontSize: 10.5, lineHeight: 1.45 };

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
  paragraph: { ...body, marginBottom: 6 },
  bullet: { flexDirection: 'row', marginBottom: 3, paddingLeft: 4 },
  // A real character, not a drawn dot: the list survives copying and résumé readers.
  bulletMark: { ...body, width: 12 },
  bulletText: { ...body, flex: 1 },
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
              <Text style={styles.bulletMark}>•</Text>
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
