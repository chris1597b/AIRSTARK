import { create } from 'zustand';
import { AuthSlice, createAuthSlice } from './slices/authSlice.ts';
import { AppModeSlice, createAppModeSlice } from './slices/appModeSlice.ts';
import { FeatureSupportSlice, createFeatureSupportSlice } from './slices/featureSupportSlice.ts';

export type AppState = AuthSlice & AppModeSlice & FeatureSupportSlice;

export const useAppStore = create<AppState>()((...a) => ({
  ...createAuthSlice(...a),
  ...createAppModeSlice(...a),
  ...createFeatureSupportSlice(...a),
}));

if (typeof window !== 'undefined' && import.meta.env.DEV) {
  (window as any).useAppStore = useAppStore;
}
