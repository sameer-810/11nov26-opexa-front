// The five parts of a project, as on the step line of the dashboard.
export const STORY = ['BOQ', 'Material', 'Site Work', 'Billing', 'Handover'];

export const steps = [
  { label: 'BOQ', note: 'Load the client work order' },
  { label: 'Ask', note: 'Site asks from the phone' },
  { label: 'Buy', note: 'Purchase orders in lots' },
  { label: 'Receive', note: 'Site counts what came' },
  { label: 'Bill', note: 'Bill what is fixed' },
];

export const features = [
  { title: 'Material Requests', body: 'Order straight from the BOQ. What has not arrived stays marked.' },
  { title: 'Clear Limits', body: 'You see at once when a request goes over the BOQ.' },
  { title: 'Site Attendance', body: 'Check in works only at the site, with a selfie.' },
  { title: 'Billing', body: 'Delivery and fixing records turn into bills, ready to print.' },
];
