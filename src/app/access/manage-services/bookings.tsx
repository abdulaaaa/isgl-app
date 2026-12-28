// The bookings used to have a page of their own. Old links open them above the list of requests.
import { Redirect } from 'expo-router';

export default function BookingsRoute() {
  return <Redirect href="/access/manage-services?kind=space&bookings=open" />;
}
