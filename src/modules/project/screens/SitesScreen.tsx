import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { CreateNew } from '../components/CreateNew';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { useData } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import type { SiteRow } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Sites'>;

const v = {
  project: (s: SiteRow) => `${s.projectCode} · ${s.projectName}`,
  site: (s: SiteRow) => `${s.code} · ${s.name}`,
  engineer: (s: SiteRow) => s.engineer?.name ?? 'Not assigned',
  status: (s: SiteRow) => (s.isMain ? 'Main site' : s.isActive ? 'Open' : 'Closed'),
};
const COLS: Column<SiteRow>[] = [
  { key: 'project', label: 'Project', width: 230, render: v.project, sort: v.project, search: v.project },
  { key: 'site', label: 'Site', width: 180, render: v.site, sort: v.site, search: v.site },
  { key: 'engineer', label: 'Site engineer', width: 150, render: v.engineer, sort: v.engineer, search: v.engineer },
  { key: 'address', label: 'Address', width: 240, render: (s) => s.address || '—', search: (s) => s.address },
  { key: 'status', label: 'Status', width: 100, render: v.status, sort: v.status },
  { key: 'open', label: 'Open requests', width: 110, align: 'right', render: (s) => String(s.openRequests), sort: (s) => s.openRequests },
];

// Every site the person may reach, across projects; tap one to open its details.
export function SitesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const fetcher = useCallback(() => projectApi.allSites(), []);
  const { data, error, reload } = useData(fetcher);
  const [q, setQ] = useState('');

  return (
    <AppScreen title="Sites" subtitle="All sites of your projects" onBack={() => navigation.navigate('Dashboard')} testID="sites-screen">
      {can(user, PERMS.PROJECT_MANAGE) ? <CreateNew title="+ Create site" testID="create-site" onGo={({ project }) => navigation.navigate('ProjectSites', { id: project.id })} /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {data && !data.length ? <EmptyState title="No sites yet" /> : null}
      {data?.length ? (
        <DataTable
          exportName="Sites"
          testID="sites"
          columns={COLS}
          rows={data}
          keyOf={(s) => s.id}
          serial
          search={q}
          empty="No site matches"
          toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Project, site, engineer or address" testID="sites-search" />}
          rowTestID={(s) => `sites-row-${s.projectCode}-${s.code}`}
          onRowPress={(s) => navigation.navigate('SiteDetail', { projectId: s.projectId, siteId: s.id })}
        />
      ) : null}
    </AppScreen>
  );
}
