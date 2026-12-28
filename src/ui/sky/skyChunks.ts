// The web build's late download, used by LazySky.web. Kept to the bare `import()` call: Metro
// splits it into its own chunk, and Jest (which cannot run `import()`) replaces it.
export const importSkia = () => import('./skia');
