import { useEffect, useState } from 'react';
import { approvalApi } from '../approval/api/approvalApi';
import { projectApi } from '../project/api/projectApi';

export type Member = { id: string; name: string };

// The project's people who have a login: material given to one of them is accepted by them in the app.
export function useMembers(projectId: string): Member[] {
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all([projectApi.get(projectId), approvalApi.people()])
      .then(([p, people]) => {
        const on = new Set([...(p.memberIds ?? []), p.engineerId, p.projectManagerId]);
        if (live) setMembers(people.filter((x) => on.has(x.id)).map((x) => ({ id: x.id, name: x.name })));
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [projectId]);
  return members;
}
