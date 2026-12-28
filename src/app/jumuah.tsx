import { Redirect } from 'expo-router';

/** Jumu'ah used to have its own page. Its details are on Today now, so old links go there. */
export default function JumuahRoute() {
  return <Redirect href="/" />;
}
