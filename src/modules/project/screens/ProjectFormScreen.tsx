import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import * as Location from 'expo-location';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { FormGrid, Panel, Split, useWide, WideField } from '../../../shared/ui/page';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { EstimateSummaryFields, emptyEstimate, estimateBody, type EstimateDraft } from '../components/EstimateSummaryFields';
import { STATUS_LABEL, type AssignableUser, type ProjectStatus, type WorkArea } from '../types';
import { validateProjectForm, type ProjectForm, type ProjectFormErrors } from '../project.validation';
import { LocationPicker } from '../../../shared/geo/LocationPicker';
import { clientApi, type Client } from '../../client/clientApi';
import { ClientBox } from '../../client/ClientBox';
import { NewClientPanel } from '../../client/NewClientPanel';
import { DateBox } from '../../procurement/components/DateBox';
import { RemindMe } from '../../reminder/RemindMe';

type Props = NativeStackScreenProps<RootStackParamList, 'NewProject' | 'EditProject'>;

// Work areas typed as "Ground Floor, First Floor": names keep their id, duplicates (any case) are dropped.
export function workAreasBody(text: string, current: WorkArea[]): { id?: string; name: string }[] {
  const seen = new Set<string>();
  return text.split(/[,\n]/).map((n) => n.trim().replace(/\s+/g, ' ')).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
    .map((name) => {
      const known = current.find((a) => a.name.toLowerCase() === name.toLowerCase());
      return known ? { id: known.id, name } : { name };
    });
}

const empty: ProjectForm = { name: '', clientName: '', siteAddress: '', clientPoNumber: '', lat: '', lng: '', geofenceRadiusM: '200', architect: '', mepConsultancy: '', shippingAddress: '', shipLat: '', shipLng: '', startDate: '', completionDate: '' };

export function ProjectFormScreen({ navigation, route }: Props) {
  const id = (route.params as { id?: string } | undefined)?.id;
  const phone = !useWide(600);
  const [form, setForm] = useState<ProjectForm>(empty);
  const [status, setStatus] = useState<ProjectStatus>('active');
  // 1A.2: the project manager, chosen from people who can manage projects ('' = none).
  const [managerId, setManagerId] = useState('');
  const [managers, setManagers] = useState<AssignableUser[]>([]);
  const [estimate, setEstimate] = useState<EstimateDraft>(emptyEstimate);
  // One project = one site: floors, buildings and zones are work areas of the project.
  const [areas, setAreas] = useState('');
  const [currentAreas, setCurrentAreas] = useState<WorkArea[]>([]);
  const [errors, setErrors] = useState<ProjectFormErrors>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [client, setClient] = useState<Client | null>(null);

  useEffect(() => {
    projectApi.assignableUsers().then((u) => setManagers(u.filter((x) => x.canManage))).catch(() => setManagers([]));
  }, []);

  useEffect(() => {
    if (!id) return;
    projectApi
      .get(id)
      .then((p) => {
        setCurrentAreas(p.workAreas ?? []);
        setAreas((p.workAreas ?? []).filter((a) => a.isActive).map((a) => a.name).join(', '));
        setForm({
          name: p.name,
          clientName: p.clientName,
          siteAddress: p.siteAddress ?? '',
          clientPoNumber: p.clientPoNumber ?? '',
          lat: p.location ? String(p.location.lat) : '',
          lng: p.location ? String(p.location.lng) : '',
          geofenceRadiusM: String(p.geofenceRadiusM),
          architect: p.architect ?? '', mepConsultancy: p.mepConsultancy ?? '', shippingAddress: p.shippingAddress ?? '',
          shipLat: p.shippingLocation ? String(p.shippingLocation.lat) : '', shipLng: p.shippingLocation ? String(p.shippingLocation.lng) : '',
          startDate: p.startDate ? p.startDate.slice(0, 10) : '', completionDate: p.completionDate ? p.completionDate.slice(0, 10) : '',
        });
        setStatus(p.status);
        setManagerId(p.projectManagerId ?? '');
        if (p.clientId) clientApi.get(p.clientId).then(setClient).catch(() => undefined);
      })
      .catch((e) => setFormError(e instanceof ApiError ? e.message : 'Could not load'))
      .finally(() => setLoading(false));
  }, [id]);

  const set = (k: keyof ProjectForm) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const chooseClient = (c: Client) => { setClient(c); setForm((f) => ({ ...f, clientName: c.name, clientPoNumber: f.clientPoNumber || c.clientPoNumber })); setErrors((e) => ({ ...e, clientName: undefined })); };
  const typeClient = (name: string) => { setClient(null); set('clientName')(name); };

  const useMyLocation = async () => {
    setFormError('');
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') throw new Error('Location permission was not given');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setForm((f) => ({ ...f, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) }));
      setErrors((e) => ({ ...e, lat: undefined, lng: undefined }));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not get your location');
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    setFormError('');
    const found = validateProjectForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    const lat = parseNumber(form.lat);
    const lng = parseNumber(form.lng);
    const body = {
      name: form.name.trim(),
      clientName: form.clientName.trim(),
      clientId: client?.id ?? null,
      siteAddress: form.siteAddress.trim(),
      clientPoNumber: form.clientPoNumber.trim(),
      architect: form.architect.trim(), mepConsultancy: form.mepConsultancy.trim(), shippingAddress: form.shippingAddress.trim(),
      shippingLocation: parseNumber(form.shipLat) !== null && parseNumber(form.shipLng) !== null ? { lat: parseNumber(form.shipLat) as number, lng: parseNumber(form.shipLng) as number } : null,
      startDate: form.startDate.trim() || null, completionDate: form.completionDate.trim() || null,
      location: lat !== null && lng !== null ? { lat, lng } : null,
      geofenceRadiusM: parseNumber(form.geofenceRadiusM) ?? 200,
      projectManagerId: managerId || null,
      workAreas: workAreasBody(areas, currentAreas),
    };
    setBusy(true);
    try {
      const saved = id ? await projectApi.update(id, { ...body, status }) : await projectApi.create({ ...body, ...estimateBody(estimate) });
      navigation.replace('ProjectDetail', { id: saved.id });
    } catch (e) {
      if (e instanceof ApiError) {
        const fe: ProjectFormErrors = {};
        e.details.forEach((d) => {
          fe[d.field as keyof ProjectFormErrors] = d.message;
        });
        setErrors(fe);
        // e.g. "Finish open material work before closing: 1 lot(s) not checked in"
        setFormError(e.code === 'OPEN_MATERIAL' ? `${e.message}: ${e.details.map((d) => d.message).join(', ')}` : e.message);
      } else setFormError('Something went wrong');
      setBusy(false);
    }
  };

  const title = id ? 'Edit Project' : 'New Project';
  if (loading) return <AppScreen title={title} onBack={() => navigation.goBack()}><ActivityIndicator /></AppScreen>;

  const cancel = <Button title="Cancel" variant="outline" onPress={() => navigation.goBack()} style={phone ? styles.flex : undefined} testID="pf-cancel" />;
  const save = <Button title="Save Project" onPress={submit} loading={busy} style={phone ? styles.flex : undefined} testID="pf-submit" />;
  return (
    <AppScreen title={title} onBack={() => navigation.goBack()} testID="project-form-screen"
      right={<><RemindMe about={id ? 'this project' : 'the new project'} projectId={id} />{phone ? null : <>{cancel}{save}</>}</>}
      footer={phone ? <>{cancel}{save}</> : undefined}>
      {formError ? <ErrorBanner message={formError} testID="project-form-error" /> : null}
      <Split
        main={(
          <Panel>
            <FormGrid>
              <TextField label="Project Name" testID="pf-name" value={form.name} onChangeText={set('name')} error={errors.name} />
              <ClientBox client={client} name={form.clientName} onChoose={chooseClient} onType={typeClient} error={errors.clientName} />
              <WideField><TextField label="Site Address" testID="pf-address" value={form.siteAddress} onChangeText={set('siteAddress')} /></WideField>
              <SelectField label="Project Manager" testID="pf-pm" value={managerId} onChange={setManagerId} placeholder="Choose" options={[{ value: '', label: 'Not Chosen' }, ...managers.map((m) => ({ value: m.id, label: m.name }))]} />
              <TextField label="Client PO Number" testID="pf-po" value={form.clientPoNumber} onChangeText={set('clientPoNumber')} placeholder="Optional" />
              <DateBox label="Start Date" testID="pf-start" value={form.startDate} onChange={set('startDate')} error={errors.startDate} />
              <DateBox label="Finish Date" testID="pf-end" value={form.completionDate} onChange={set('completionDate')} error={errors.completionDate} />
              <WideField><TextField label="Floors Or Areas" testID="pf-areas" value={areas} onChangeText={setAreas} placeholder="Ground Floor, First Floor, Terrace" error={errors.workAreas} /></WideField>
              <TextField label="Architect" testID="pf-architect" value={form.architect} onChangeText={set('architect')} placeholder="Optional" />
              <TextField label="MEP Consultant" testID="pf-mep" value={form.mepConsultancy} onChangeText={set('mepConsultancy')} placeholder="Optional" />
              {id ? <SelectField label="Status" testID="pf-status" value={status} onChange={(v) => setStatus(v as ProjectStatus)} options={(['active', 'closing', 'closed'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] }))} /> : null}
            </FormGrid>
            {errors.projectManagerId ? <Text style={styles.bad}>{errors.projectManagerId}</Text> : null}
          </Panel>
        )}
        side={<NewClientPanel onAdded={chooseClient} />}
      />
      <Panel title="Where The Site Is" note="People can check in only when they are near this place.">
        <FormGrid columns={3}>
          <TextField label="Latitude" testID="pf-lat" value={form.lat} onChangeText={set('lat')} error={errors.lat} keyboardType="numbers-and-punctuation" placeholder="19.017600" />
          <TextField label="Longitude" testID="pf-lng" value={form.lng} onChangeText={set('lng')} error={errors.lng} keyboardType="numbers-and-punctuation" placeholder="72.817200" />
          <TextField label="Check In Distance (Metres)" testID="pf-radius" value={form.geofenceRadiusM} onChangeText={set('geofenceRadiusM')} error={errors.geofenceRadiusM} keyboardType="number-pad" />
        </FormGrid>
        <Button title="Use Where I Am Now" icon="pin" variant="outline" onPress={useMyLocation} loading={locating} style={styles.start} testID="pf-locate" />
        <LocationPicker address={form.siteAddress} lat={form.lat} lng={form.lng} onChange={(lat, lng) => { setForm((f) => ({ ...f, lat, lng })); setErrors((e) => ({ ...e, lat: undefined, lng: undefined })); }} testID="pf-loc" />
      </Panel>
      <Panel title="Where Material Is Delivered" note="Only when it is not the site address.">
        <TextField label="Delivery Address" testID="pf-ship" value={form.shippingAddress} onChangeText={set('shippingAddress')} placeholder="Optional" />
        <LocationPicker address={form.shippingAddress} lat={form.shipLat} lng={form.shipLng} onChange={(lat, lng) => { setForm((f) => ({ ...f, shipLat: lat, shipLng: lng })); setErrors((e) => ({ ...e, shipLat: undefined })); }} testID="pf-ship-loc" />
        {errors.shipLat ? <Text style={styles.bad}>{errors.shipLat}</Text> : null}
      </Panel>
      {!id ? <EstimateSummaryFields value={estimate} onChange={setEstimate} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  bad: { fontSize: 14, color: colors.danger },
});
