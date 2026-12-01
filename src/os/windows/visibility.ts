import { createContext, useContext } from 'react';

/**
 * Whether the app's window is on screen. Apps keep running in the background (so they keep their state and
 * show a live preview in the app switcher); heavy apps can use this to pause work, like a 3D render loop.
 */
export const WindowVisible = createContext(true);
export const useWindowVisible = () => useContext(WindowVisible);
