// Pieces shared by the service manager screens.
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';

import type { AuthState } from '../../auth';
import { serviceErrorReason } from '../../data/services';
import { Notice } from '../../ui/form';
import { Loading, Page } from '../access-admin/parts';

export const TITLE = 'Manage requests';

/**
 * The page to show instead, or null to carry on. Who is a manager is never decided here: only the
 * server's answer says so, and after a refusal nothing else is shown.
 */
export function gate(auth: AuthState, error: unknown): ReactNode {
  if (auth.status === 'loading') {
    return (
      <Page>
        <Loading label="Checking your sign-in" />
      </Page>
    );
  }
  if (auth.status === 'signedOut') {
    return (
      <Page>
        <Notice
          title="Sign in to manage requests"
          action={{ label: 'Go to Services', onPress: () => router.push('/access' as Href) }}
        />
      </Page>
    );
  }
  if (serviceErrorReason(error) === 'not-manager') {
    return (
      <Page>
        <Notice title="Only the managers who handle these can open this page." />
      </Page>
    );
  }
  return null;
}
