import { Redirect } from 'expo-router';

// Placeholder route for the "Scan" tab button. Pressing the tab opens /scan directly
// (see the tabPress listener in (tabs)/_layout.tsx); this only runs if someone deep-links here.
export default function ScanTab() {
  return <Redirect href="/scan" />;
}
