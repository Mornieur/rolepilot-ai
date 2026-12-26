import { Document, Font, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';

import { layoutResume, toWinAnsi } from './blocks';

// Never split words with hyphens: résumé readers (people and ATS) should see whole words.
Font.registerHyphenationCallback((word) => [word]);

// react-pdf computes lineHeight from the style's own fontSize (18 when absent), not the inherited one.
const body = { fontSize: 10, lineHeight: 1.32 };
const muted = '#4b5563';

const styles = StyleSheet.create({
  page: {
    paddingTop: 38,
    paddingBottom: 44,
    paddingHorizontal: 48,
    fontFamily: 'Helvetica',
    fontSize: 10,
    // No lineHeight here: on the Page it suppresses the `render` footer (react-pdf 4.9).
    color: '#111827',
  },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 16, marginBottom: 14 },
  name: { fontFamily: 'Helvetica-Bold', fontSize: 20, marginBottom: 6 },
  contact: { ...body, color: muted },
  heading: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 12,
    marginTop: 9,
    marginBottom: 4,
    paddingBottom: 3,
    borderBottomWidth: 0.75,
    borderBottomColor: '#9ca3af',
  },
  entry: { marginTop: 7, marginBottom: 3 },
  entryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  entryTitle: { ...body, fontFamily: 'Helvetica-Bold', fontSize: 10.5, flex: 1 },
  entryDates: { ...body, color: muted, marginLeft: 12 },
  strong: { fontFamily: 'Helvetica-Bold' },
  paragraph: { ...body, marginBottom: 3 },
  bullet: { flexDirection: 'row', marginBottom: 2, paddingLeft: 4 },
  // A real character, not a drawn dot: the list survives copying and résumé readers.
  bulletMark: { ...body, width: 12 },
  bulletText: { ...body, flex: 1 },
  footer: { position: 'absolute', bottom: 22, left: 48, fontSize: 8.5, color: '#6b7280' },
});

export function ResumeDocument({ title, content }: { title: string; content: string }) {
  const { name, contact, nodes } = layoutResume(toWinAnsi(content));
  return (
    <Document title={toWinAnsi(title)} creator="RolePilot" producer="RolePilot" language="pt-BR">
      <Page size="A4" style={styles.page} wrap>
        {name === null ? (
          <Text style={styles.title}>{toWinAnsi(title)}</Text>
        ) : (
          <>
            <Text style={styles.name}>{name}</Text>
            {contact.map((line, index) => (
              <Text key={index} style={styles.contact}>
                {line}
              </Text>
            ))}
          </>
        )}
        {nodes.map((node, index) => {
          if (node.kind === 'heading')
            return (
              <Text key={index} style={styles.heading} minPresenceAhead={48}>
                {node.text}
              </Text>
            );
          if (node.kind === 'entry')
            return (
              <View key={index} style={styles.entry} minPresenceAhead={32}>
                <View style={styles.entryRow} wrap={false} minPresenceAhead={24}>
                  <Text style={styles.entryTitle}>{node.title}</Text>
                  {node.dates && <Text style={styles.entryDates}>{node.dates}</Text>}
                </View>
                {node.lines.map((line, lineIndex) => (
                  <Text key={lineIndex} style={body}>
                    {line}
                  </Text>
                ))}
              </View>
            );
          if (node.kind === 'bullet')
            return (
              <View key={index} style={styles.bullet} wrap={false}>
                <Text style={styles.bulletMark}>•</Text>
                <Text style={styles.bulletText}>{node.text}</Text>
              </View>
            );
          return (
            <Text key={index} style={styles.paragraph}>
              {node.kind === 'labelled' && <Text style={styles.strong}>{node.label}: </Text>}
              {node.text}
            </Text>
          );
        })}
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
