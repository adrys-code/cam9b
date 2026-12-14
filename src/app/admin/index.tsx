import { Redirect } from 'expo-router';

/** /admin opens the members section; the tab bar switches between sections. */
export default function AdminIndex() {
  return <Redirect href="/admin/members" />;
}
