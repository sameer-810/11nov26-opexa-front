import { useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../shared/designSystem';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { Icon } from '../../shared/ui/Icon';
import { Panel, useWide } from '../../shared/ui/page';
import type { ImportDocType, ImportPreview, ImportRowBase } from './importApi';
import { SheetColumns } from './SheetColumns';
import { useExcelImport } from './useExcelImport';

export type ImportFrame = (p: { help: string; right?: ReactNode; footer?: ReactNode; onBack?: () => void; children: ReactNode }) => ReactElement;
type Props<R extends ImportRowBase, X> = {
  docType: ImportDocType; fields: Record<string, unknown>; frame: ImportFrame; onDone: (result: ImportPreview<R, X>) => void;
  labels: Record<string, string>; // the page's own names for the fields
  help: { columns: string; rows: string }; goes: string; about: ReactNode; foot: string;
  // The checked rows, and what the uploader still has to choose. recheck: check the file again with the current choices.
  rows: (preview: ImportPreview<R, X>, recheck: () => void) => ReactNode;
  confirmLabel: (preview: ImportPreview<R, X>) => string;
  // Two pages: first the columns, then the checked rows. Else both on one page.
  steps?: boolean;
};

// An Excel upload as a page of its own: the uploader's sheet with a choice above each column, then the checked rows.
// Nothing is saved before the last button, and it is offered only when every row is good.
export function ExcelImportSheet<R extends ImportRowBase, X = unknown>({ docType, fields, frame, onDone, labels, help, goes, about, foot, rows, confirmLabel, steps }: Props<R, X>) {
  const { file, preview, mapping, setMapping, error, busy, dirty, setDirty, check, pick, chooseSheet, confirm } = useExcelImport<R, X>({ docType, fields, onDone });
  const [step, setStep] = useState<'columns' | 'rows'>('columns');
  const wide = useWide(600);
  const grow = wide ? undefined : { flex: 1 };
  const page = (right: ReactNode, children: ReactNode, line = help.columns, onBack?: () => void) => frame({ help: line, right: wide ? right : undefined, footer: wide ? undefined : right, onBack, children });

  if (!file || !preview) {
    return page(undefined, (
      <View style={styles.gap} testID={`import-${docType}`}>
        <Pressable onPress={pick} disabled={busy === 'check'} accessibilityRole="button" style={styles.drop} testID="import-choose">
          <Icon name="upload" size={28} color={colors.text} />
          <Text style={styles.b}>{busy === 'check' ? 'Reading the file…' : 'Choose Excel File'}</Text>
          <Text style={styles.small}>An .xlsx or .csv file, as you received it</Text>
        </Pressable>
        {error ? <ErrorBanner message={error} testID="import-error" /> : null}
        {about}
      </View>
    ));
  }

  // The uploader's own choice for a column, else the one the system found (unless that field now has another column).
  const own = mapping?.columns ?? {};
  const fieldOf = (col: number) => {
    if (own[String(col)] !== undefined) return own[String(col)];
    const found = preview.columns.find((c) => c.col === col)?.field ?? '';
    return Object.values(own).includes(found) ? '' : found;
  };
  const setField = (col: number, field: string) => {
    const kept = Object.entries(own).filter(([c, f]) => c !== String(col) && !(field && f === field));
    setMapping({ headerRow: preview.headerRow, columns: Object.fromEntries([...kept, [String(col), field]]) });
    setDirty(true);
  };
  const named = preview.fields.map((f) => ({ ...f, label: labels[f.key] ?? f.label }));
  const used = new Set(preview.columns.map((c) => fieldOf(c.col)));
  const covered = new Set(named.filter((f) => used.has(f.key)).flatMap((f) => f.covers ?? []));
  const missing = named.filter((f) => f.required && !used.has(f.key) && !covered.has(f.key));
  // Another field that would do instead of some of the missing ones.
  const instead = named.filter((f) => f.covers?.some((k) => missing.some((m) => m.key === k))).map((f) => f.label);
  const recheck = async () => { if (await check(file, mapping)) setStep('rows'); };
  const good = !preview.needsMapping && !dirty && preview.errorCount === 0 && preview.rows.length > 0;

  const another = <Button title="Choose Another File" variant="outline" onPress={() => { setStep('columns'); void pick(); }} style={grow} testID="import-another" />;
  const checkRows = <Button title="Check The Rows" onPress={() => (dirty || preview.needsMapping ? void recheck() : setStep('rows'))} loading={busy === 'check'} disabled={missing.length > 0} style={grow} testID="import-recheck" />;
  const save = good ? <Button title={confirmLabel(preview)} onPress={confirm} loading={busy === 'import'} style={grow} testID="import-confirm" /> : null;
  const duplicate = preview.duplicateOf ? <Text style={styles.warn} testID="import-duplicate">This file was already added as {preview.duplicateOf.number}{preview.duplicateOf.uploadedBy ? ` by ${preview.duplicateOf.uploadedBy}` : ''}.</Text> : null;
  const checked = preview.needsMapping || dirty ? null : <>{duplicate}{rows(preview, () => { void check(file, mapping); })}</>;
  const failed = error ? <ErrorBanner message={error} testID="import-error" /> : null;

  if (steps && step === 'rows' && checked) {
    return page(<><Button title="Back To Columns" variant="outline" onPress={() => setStep('columns')} style={grow} testID="import-back" />{save}</>, <>{failed}{checked}</>, help.rows, () => setStep('columns'));
  }
  return page(<>{another}{steps || dirty || preview.needsMapping ? checkRows : save}</>, (
    <>
      <Panel>
        <View style={styles.file}>
          <View><Text style={styles.b} testID="import-file">{file.name}</Text><Text style={styles.small}>{preview.sheet}, headings on row {preview.headerRow}</Text></View>
          <Text style={styles.text}>{goes}</Text>
        </View>
        {preview.sheets.length > 1 ? <ChoiceChips label="Which Sheet" options={preview.sheets.map((x) => ({ value: x, label: x }))} value={preview.sheet} testID="import-sheet" onChange={chooseSheet} /> : null}
      </Panel>
      {failed}
      {missing.length ? <Text style={styles.bad} testID="import-missing">Still to choose: {missing.map((f) => f.label).join(', ')}.{instead.length ? ` Or choose ${instead.join(', ')} instead of the price columns.` : ''}</Text>
        : dirty ? <Text style={styles.warn} testID="import-dirty">You changed the columns. Press Check The Rows.</Text> : null}
      <SheetColumns key={preview.sheet} columns={preview.columns} rows={preview.firstRows ?? []} fields={named} fieldOf={fieldOf} onChange={setField} />
      <Text style={styles.note}>{foot}</Text>
      {steps ? null : checked}
    </>
  ));
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  drop: { alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 190, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
  file: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  note: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  bad: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.danger },
  warn: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: '#8A3F0C' },
});
