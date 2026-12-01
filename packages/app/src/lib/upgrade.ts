import { createStore } from './store';

// Set when the server refuses this build; the app stops and shows the update screen.
export const upgradeRequired = createStore(false);

// Set when the server speaks a newer protocol this build still works with.
export const newerAvailable = createStore(false);

export const requireUpgrade = () => {
    if (!upgradeRequired.get()) upgradeRequired.set(true);
};
