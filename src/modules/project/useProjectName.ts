import { useEffect, useState } from 'react';
import { cached } from '../../shared/api/apiClient';
import { brandName } from '../../shared/format';
import { projectApi } from './api/projectApi';

// The name of a project for a page title; empty until it is known.
export function useProjectName(projectId?: string): string {
  const [name, setName] = useState('');
  useEffect(() => {
    let live = true;
    setName('');
    if (projectId) cached(() => projectApi.get(projectId), (p) => { if (live) setName(brandName(p?.name)); }).catch(() => undefined);
    return () => { live = false; };
  }, [projectId]);
  return name;
}

// Project names by id, for lists of records that carry only the project's id.
export function useProjectNames(wanted = true): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    if (wanted) cached(() => projectApi.list(), (all) => { if (live) setNames(Object.fromEntries((all ?? []).map((p) => [p.id, brandName(p.name)]))); }).catch(() => undefined);
    return () => { live = false; };
  }, [wanted]);
  return names;
}
