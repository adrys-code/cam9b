import { Redirect } from 'expo-router';

/** /profile/comandes: the orders now live in the profile's «Comandes» tab (old links keep working). */
export default function MyOrdersRedirect() {
  return <Redirect href="/profile?tab=comandes" />;
}
