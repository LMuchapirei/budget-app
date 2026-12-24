import { createContext, useContext } from 'react';

/** Restart the app's data layer so it reads everything from storage again. */
export const ReloadContext = createContext<() => void>(() => undefined);
export const useReload = () => useContext(ReloadContext);
