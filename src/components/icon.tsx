// Line icons from the lo-fi prototype, drawn with react-native-svg.
// Icons are decorative: every place that uses one also has a visible text label
// or an accessibilityLabel on the button around it.

import { View, type ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export type IconName =
  | 'logo' | 'home' | 'camera' | 'document' | 'settings' | 'chevronRight' | 'chevronLeft' | 'chevronDown'
  | 'close' | 'bolt' | 'image' | 'pencil' | 'shieldAlert' | 'shieldCheck' | 'clock'
  | 'check' | 'plus' | 'share' | 'search' | 'warning';

type Props = { name: IconName; size?: number; color?: ColorValue; strokeWidth?: number };

export function Icon({ name, size = 24, color = colors.ink, strokeWidth = 2 }: Props) {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  // aria-hidden keeps decorative icons out of VoiceOver, TalkBack and web screen readers.
  return (
    <View aria-hidden pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {paths(name, common)}
      </Svg>
    </View>
  );
}

function paths(name: IconName, p: object) {
  switch (name) {
    case 'logo':
      return (
        <>
          <Path d="M6 3h8.25l4.5 4.5V21H6z" {...p} />
          <Path d="M14.25 3v4.5h4.5" {...p} />
          <Path d="M9 12h6.75M9 15.75h6.75" {...p} />
        </>
      );
    case 'home':
      return <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...p} />;
    case 'camera':
      return (
        <>
          <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" {...p} />
          <Circle cx="12" cy="13" r="4" {...p} />
        </>
      );
    case 'document':
      return (
        <>
          <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" {...p} />
          <Path d="M14 2v6h6" {...p} />
          <Path d="M8 13h8M8 17h8" {...p} />
        </>
      );
    case 'settings':
      return (
        <>
          <Circle cx="12" cy="12" r="3" {...p} />
          <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" {...p} />
        </>
      );
    case 'chevronRight':
      return <Path d="M9 6l6 6-6 6" {...p} />;
    case 'chevronDown':
      return <Path d="M6 9l6 6 6-6" {...p} />;
    case 'chevronLeft':
      return <Path d="M15 6l-6 6 6 6" {...p} />;
    case 'close':
      return <Path d="M6 6l12 12M18 6L6 18" {...p} />;
    case 'bolt':
      return <Path d="M13 2L4 14h7l-1 8 9-12h-7z" {...p} />;
    case 'image':
      return (
        <>
          <Rect x="3" y="3" width="18" height="18" rx="2" {...p} />
          <Circle cx="8.5" cy="8.5" r="1.5" {...p} />
          <Path d="M21 15l-5-5L5 21" {...p} />
        </>
      );
    case 'pencil':
      return (
        <>
          <Path d="M12 20h9" {...p} />
          <Path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" {...p} />
        </>
      );
    case 'shieldAlert':
      return (
        <>
          <Path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" {...p} />
          <Path d="M12 8v5M12 16.5v.01" {...p} />
        </>
      );
    case 'shieldCheck':
      return (
        <>
          <Path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" {...p} />
          <Path d="M8.5 12l2.5 2.5 4.5-5" {...p} />
        </>
      );
    case 'clock':
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M12 7v5l3 2" {...p} />
        </>
      );
    case 'check':
      return <Path d="M5 12l5 5 9-10" {...p} />;
    case 'plus':
      return <Path d="M12 5v14M5 12h14" {...p} />;
    case 'share':
      return (
        <>
          <Path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" {...p} />
          <Path d="M16 6l-4-4-4 4M12 2v13" {...p} />
        </>
      );
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="7" {...p} />
          <Path d="M20 20l-4-4" {...p} />
        </>
      );
    case 'warning':
      return <Path d="M12 3l10 18H2zM12 10v5M12 18v.01" {...p} />;
  }
}
