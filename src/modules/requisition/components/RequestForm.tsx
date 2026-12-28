import { createElement, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { env } from '../../../config/env';
import { colors, radius } from '../../../shared/designSystem';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { useWide } from '../../../shared/ui/page';
import { errText } from '../../inventory/ui';
import { openPrint } from '../../invoice/invoiceApi';
import { requisitionApi } from '../api/requisitionApi';

const PAPER = 820; // the form is laid out for a sheet of this width; a phone shows it smaller
const HEIGHT = 1000;

// The company form of a request, exactly as the server prints it.
export function RequestForm({ requisitionId }: { requisitionId: string }) {
  const [html, setHtml] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [room, setRoom] = useState(0);
  const wide = useWide(600);
  const web = Platform.OS === 'web';
  useEffect(() => {
    let on = true;
    (async () => {
      try {
        const link = await requisitionApi.printLink(requisitionId);
        if (!on) return;
        setUrl(link.url);
        if (!web) return;
        const page = await (await fetch(env.apiUrl + link.url)).text();
        if (on) setHtml(page.replace('</head>', '<style>.toolbar{display:none!important}</style></head>')); // this page has its own buttons
      } catch (e) { if (on) setError(errText(e)); }
    })();
    return () => { on = false; };
  }, [requisitionId, web]);
  const scale = Math.min(1, room / PAPER);
  return (
    <View style={styles.gap} testID="request-form">
      {error ? <ErrorBanner message={error} testID="request-form-error" /> : null}
      {web ? (
        <View style={[styles.paper, { height: HEIGHT * scale }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
          {!html && !error ? <ActivityIndicator style={styles.wait} /> : null}
          {html && room ? createElement('iframe', { srcDoc: html, title: 'Company form', sandbox: '', style: { border: 0, width: scale < 1 ? PAPER : '100%', height: HEIGHT, transform: `scale(${scale})`, transformOrigin: '0 0' } }) : null}
        </View>
      ) : null}
      {wide ? null : <Text style={styles.text}>This is the same company form as the printed one.</Text>}
      {!wide || !web ? <Button title="See Full Size" variant="outline" onPress={() => { void openPrint(url); }} disabled={!url} testID="request-form-full" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  paper: { overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  wait: { margin: 40 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
});
