'use client';

import { useState } from 'react';
import { useServerInsertedHTML } from 'next/navigation';
import { ServerStyleSheet, StyleSheetManager, type IStyleSheetManager } from 'styled-components';
import { feitozaThemePlugin } from '@/lib/feitoza-theme';

// The same plugins on the server and in the browser: plugin names are part of the class hashes.
const stylisPlugins = [feitozaThemePlugin] as unknown as IStyleSheetManager['stylisPlugins'];

export function StyledComponentsRegistry({ children }: { children: React.ReactNode }) {
  const [sheet] = useState(() => new ServerStyleSheet());
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement();
    sheet.instance.clearTag();
    return <>{styles}</>;
  });
  if (typeof window !== 'undefined')
    return <StyleSheetManager stylisPlugins={stylisPlugins}>{children}</StyleSheetManager>;
  return (
    <StyleSheetManager sheet={sheet.instance} stylisPlugins={stylisPlugins}>
      {children}
    </StyleSheetManager>
  );
}
