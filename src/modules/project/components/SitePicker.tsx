import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { colors } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import type { ProjectSite } from '../types';

type Props = { projectId: string; value: string; onChange: (siteId: string) => void; label?: string; testID?: string };

// Phase 3: which site of the project the stock is at (each site keeps its own stock). Lists only the open sites this
// person may reach; picks the only one, else the main site, so a form never goes out without a site.
export function SitePicker({ projectId, value, onChange, label = 'Site', testID = 'site-picker' }: Props) {
  const [sites, setSites] = useState<ProjectSite[] | null>(null);
  useEffect(() => {
    let live = true;
    setSites(null);
    if (!projectId) return undefined;
    projectApi.sites(projectId).then((list) => {
      if (!live) return;
      const open = list.filter((s) => s.isActive);
      setSites(open);
      if (!open.some((s) => s.id === value)) onChange((open.find((s) => s.isMain) ?? open[0])?.id ?? '');
    }).catch(() => live && setSites([]));
    return () => { live = false; };
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!projectId || !sites) return null;
  if (sites.length === 1) return <Text style={{ fontSize: 13, color: colors.textMuted }} testID={`${testID}-only`}>{label}: {sites[0].name}</Text>;
  return <ChoiceChips label={label} value={value} onChange={onChange} options={sites.map((s) => ({ value: s.id, label: s.name }))} testID={testID} />;
}
