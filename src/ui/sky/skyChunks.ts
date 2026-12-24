// The web build's two late downloads, used by LazySky.web. Kept to the bare `import()` calls:
// Metro splits these into separate chunks, and Jest (which cannot run `import()`) replaces them.

export const importCanvasKit = () => import('@shopify/react-native-skia/lib/module/web');
export const importSky = () => import('./Sky');
