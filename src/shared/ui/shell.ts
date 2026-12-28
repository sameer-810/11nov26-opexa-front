import { createContext, useContext } from 'react';

// What the phone frame tells the page header: which project is open, the unread messages, and where they open.
export type PhoneFrame = { place: string; inProject: boolean; unread: number; openPlace: () => void; openMessages: () => void };
export const PhoneFrameContext = createContext<PhoneFrame | null>(null);
export const usePhoneFrame = () => useContext(PhoneFrameContext);
