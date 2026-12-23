// The 3D code is large, and drawing on paper or on screen does not need it.
export const loadFish3DPreview = () =>
  import('./Fish3DPreview').then((module) => ({ default: module.Fish3DPreview }));
