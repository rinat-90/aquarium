// The dialog can film a fish, which needs the large 3D code.
export const loadShareFishDialog = () =>
  import('./ShareFishDialog').then((module) => ({ default: module.ShareFishDialog }));
