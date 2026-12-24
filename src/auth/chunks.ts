// The only way in to the Firebase Auth, Functions and native Google code, so the web app's first
// download does not include it. Tests replace this module: Jest cannot run import().
export const importClient = () => import('./client');
export const importFunctions = () => import('./functions');
export const importNativeGoogle = () => import('./nativeGoogle');
