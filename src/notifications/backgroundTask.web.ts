// Browsers can't schedule reminders, so there is no background task to define or register.
import type { registerTopUp as native } from './backgroundTask';

export const registerTopUp: typeof native = async () => {};
