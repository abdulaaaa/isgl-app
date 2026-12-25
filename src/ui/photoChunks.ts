// The only way in to the photo picker and image resizing, so the web app's first download does not
// include them. Tests replace this module: Jest cannot run import().
export const importImagePicker = () => import('expo-image-picker');
export const importImageManipulator = () => import('expo-image-manipulator');
